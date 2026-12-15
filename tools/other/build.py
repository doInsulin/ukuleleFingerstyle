"""Rebuild the four bundled editions. No Python or Node needed at runtime."""
from hashlib import sha256
import json
from pathlib import Path
import re
from subprocess import check_output
from xml.etree import ElementTree as ET
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]


def score_file(path):
    return {"file": path, "sha256": sha256((ROOT / path).read_bytes()).hexdigest()}


def musescore(path, count):
    """Read the single-voice-per-staff passages in the two MuseScore 2.06 files."""
    with ZipFile(ROOT / path) as archive:
        xml, = [key for key in archive.namelist() if key.endswith(".mscx")]
        root = ET.fromstring(archive.read(xml))
    assert root.get("version") == "2.06"
    score = root.find("Score")
    assert score.findtext("metaTag[@name='arranger']") == "Paul De Bra"
    assert score.findtext("metaTag[@name='copyright']") == "Creative Commons Attribution"
    ppq = int(score.findtext("Division"))
    notes, graces, bars, meters, tempos, octave_lines = [], [], [0], [], [], []
    divisors = {"half": 2, "quarter": 4, "eighth": 8, "16th": 16, "32nd": 32}
    for staff in score.findall("Staff"):
        track = int(staff.get("id"))
        ties, velocity, ottava = {}, 80, None
        measures = staff.findall("Measure")
        assert len(measures) >= count
        for i, m in enumerate(measures[:count]):
            assert int(m.get("number")) == i + 1 and m.get("len") is None
            assert m.find("startRepeat") is None and m.find("endRepeat") is None
            tick, tuplets = bars[i], {}
            if track == 1:
                sig = m.find("TimeSig")
                if sig is not None:
                    meters.append([tick, int(sig.findtext("sigN")), int(sig.findtext("sigD"))])
                _, num, den = meters[-1]
                bars.append(tick + ppq * 4 * num // den)
            for e in m:
                if e.tag == "Dynamic":
                    # sf/sfz annotate an accent with velocity=0, not a dynamic reset.
                    velocity = int(e.findtext("velocity")) or velocity
                elif e.tag == "tick":
                    # Mid-rest tempo annotations in the opening cadenza.
                    tick = int(e.text)
                    assert bars[i] <= tick <= bars[i+1]
                elif e.tag == "Tempo" and track == 1:
                    tempos.append([tick, round(float(e.findtext("tempo")) * 60)])
                elif e.tag == "Tuplet":
                    tuplets[e.get("id")] = (int(e.findtext("normalNotes")), int(e.findtext("actualNotes")))
                elif e.tag == "Ottava":
                    assert ottava is None
                    shift = {"8va": 12, "8vb": -12}[e.findtext("subtype")]
                    ottava = (e.get("id"), tick, shift)
                elif e.tag == "endSpanner" and ottava and e.get("id") == ottava[0]:
                    octave_lines.append([ottava[1], tick, track, ottava[2]])
                    ottava = None
                elif e.tag in ("Chord", "Rest"):
                    value = e.findtext("durationType")
                    dur = bars[i+1] - bars[i] if value == "measure" else ppq * 4 // divisors[value]
                    dur += sum(dur // 2**d for d in range(1, int(e.findtext("dots", "0")) + 1))
                    if e.find("Tuplet") is not None:
                        normal, actual = tuplets[e.findtext("Tuplet")]
                        assert dur * normal % actual == 0
                        dur = dur * normal // actual
                    ornament = next((c.tag for c in e if c.tag in ("acciaccatura", "grace16", "grace32")), None)
                    for n in e.findall("Note"):
                        # Note.pitch includes the instrument transposition. Apply only
                        # the separate octave lines to obtain the played MIDI pitch.
                        pitch = int(n.findtext("pitch")) + (ottava[2] if ottava else 0)
                        if ornament:
                            graces.append([tick, pitch, track, ornament, int(n.findtext("lid"))])
                            continue
                        if n.find("endSpanner") is not None:
                            note = ties.pop(n.find("endSpanner").get("id"))
                            assert note[2] == pitch and note[0] + note[1] == tick
                            note[1] += dur
                        else:
                            note = [tick, dur, pitch, track, velocity]
                            notes.append(note)
                        if n.find("Tie") is not None:
                            ties[n.find("Tie").get("id")] = note
                    if not ornament:
                        tick += dur
            assert tick == bars[i+1], (path, track, i+1, tick, bars[i+1])
        assert not ties and ottava is None
    notes.sort(key=lambda n: (n[0], n[3], n[2]))
    return dict(**score_file(path), ppq=ppq, meter=meters[0][1:], meters=meters,
                bpm=tempos[0][1], tempos=tempos, bars=bars, notes=notes,
                graceNotes=graces, octaveLines=octave_lines, melodyTrack=1,
                license="CC BY 4.0", licenseUrl="https://creativecommons.org/licenses/by/4.0/")


def midi(path):
    # Use the same bundled SMF decoder as the browser import path.
    js = """const {parseMidi} = require('./vendor/midi-file.js');
            const obj = parseMidi(require('fs').readFileSync(process.argv[1]));
            process.stdout.write(JSON.stringify(obj));"""
    smf = json.loads(check_output(["node", "-e", js, path], cwd=ROOT))
    ppq = smf["header"]["ticksPerBeat"]
    control = smf["tracks"][0]
    sig = next(e for e in control if e["type"] == "timeSignature")
    meter = [sig["numerator"], sig["denominator"]]
    tempo = next(e for e in control if e["type"] == "setTempo")
    bpm = round(60_000_000 / tempo["microsecondsPerBeat"])
    notes = []
    for track, events in enumerate(smf["tracks"][1:], 1):
        tick, active = 0, {}
        for e in events:
            tick += e["deltaTime"]
            if e["type"] == "noteOn":
                key = (e["channel"], e["noteNumber"])
                assert key not in active
                active[key] = (tick, e["velocity"])
            elif e["type"] == "noteOff":
                on, velocity = active.pop((e["channel"], e["noteNumber"]))
                notes.append([on, tick-on, e["noteNumber"], track, velocity])
        assert not active
    notes.sort(key=lambda n: (n[0], n[3], n[2]))
    return dict(**score_file(path), notationFile=path[:-3] + "ly", ppq=ppq,
                meter=meter, bpm=bpm, notes=notes)


def caprice():
    score = midi("sources/caprice/Caprice_24.mid")
    ppq = score["ppq"]
    # The articulated MIDI plays bars 1–4 twice and starts variation I grace notes
    # before the last rest has elapsed. Follow TEMA's written rhythm, validating
    # each onset and pitch against the MIDI rather than using staccato lengths.
    ly = (ROOT / score["notationFile"]).read_text(encoding="utf8")
    theme = ly.split(r"\time 2/4", 1)[1].split(r'\bar "||"', 1)[0]
    found = {(t, p % 12): (p, v) for t, _, p, _, v in score["notes"] if t < 32 * ppq}
    tick, notes = 0, []
    for name, length in re.findall(r"(?<![A-Za-z\\])([a-gr](?:s|f)?)[,']*(\d*)(?![A-Za-z])", theme):
        if length:
            dur = ppq * 4 // int(length)
        if name != "r":
            pitch_class = dict(c=0, d=2, e=4, f=5, g=7, a=9, b=11)[name[0]]
            pitch_class += {"s": 1, "f": -1, "": 0}[name[1:]]
            midi_tick = tick if tick < 8 * ppq else tick + 8 * ppq
            pitch, velocity = found[midi_tick, pitch_class]
            notes.append([tick, dur, pitch, 1, velocity])
        tick += dur
    assert tick == 24 * ppq and len(notes) == 64
    score.update(notes=notes, bars=list(range(0, tick + 1, 2 * ppq)),
                 sourceSegments=[dict(start=0, end=8 * ppq, sourceStart=0),
                                 dict(start=8 * ppq, end=tick, sourceStart=16 * ppq)])
    return dict(**score, id="caprice", title="第24首随想曲", composer="帕格尼尼", opus="Op.1 No.24",
                range="主题节选 · 第 1–12 小节", keys=[[0, "Am"]],
                source="Mutopia #2000 · 小提琴谱 © 2015 Samuel Rummel",
                url="https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2000",
                license="CC BY-SA 4.0", licenseUrl="https://creativecommons.org/licenses/by-sa/4.0/",
                credit="按原谱主题改编，反复段只奏一遍，保留记谱时值。改编谱沿用 CC BY-SA 4.0。")


def moonlight():
    score = midi("sources/moonlight/moonlight-guitar-duo.mid")
    # The last half rest survives only in the LilyPond edition.
    bar = 4 * score["ppq"]
    assert len(score["notes"]) == 1061
    assert max(t + d for t, d, *_ in score["notes"]) == 69 * bar - bar // 2
    return dict(**score, id="moonlight", title="月光奏鸣曲·第一乐章", composer="贝多芬", opus="Op.27 No.2",
                range="全乐章 · 第 1–69 小节", keys=[[0, "Dm"]], bars=list(range(0, 70 * bar, bar)),
                source="Mutopia #2101 · F. Tárrega 与 J. J. Olson 改编，Jeffrey Olson 制谱",
                url="https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2101",
                license="Public Domain", licenseUrl="https://www.mutopiaproject.org/legal.html#publicdomain",
                credit="据 D 小调吉他二重奏版改编，含原谱末小节二分休止。")


if __name__ == "__main__":
    czardas = dict(**musescore("sources/czardas/Czardas.mscz", 12), id="czardas", title="查尔达什",
                   composer="蒙蒂", opus="Csárdás", range="节选 · 第 1–12 小节", keys=[[0, "Dm"]],
                   source="Paul De Bra（2019）· 手风琴乐团改编谱 · IMSLP #561774",
                   url="https://www.de-bra.nl/arrangements.html#czardas",
                   credit="据手风琴乐团版开头慢板改编，未计拍的装饰音单独保留，不参与编配。")
    spring = dict(**musescore("sources/spring/chanson-de-printemps.mscz", 90), id="spring", title="春之歌",
                  composer="门德尔松", opus="Op.62 No.6", range="全曲 · 第 1–90 小节", keys=[[0, "A"]],
                  source="Paul De Bra（2019）· 手风琴四重奏改编谱 · IMSLP #596077",
                  url="https://www.de-bra.nl/arrangements.html#chanson-de-printemps",
                  credit="据手风琴四重奏版改编，未计拍的装饰音单独保留，不参与编配。")
    assert len(czardas["notes"]) == 303 and czardas["meters"] == [[0, 2, 4], [2880, 4, 4]]
    assert len(spring["notes"]) == 1112 and spring["meters"] == [[0, 2, 4]]
    rows = []
    for item in [czardas, spring, moonlight(), caprice()]:
        assert all(0 <= t < t+d <= item["bars"][-1] and 0 <= p <= 127 and 1 <= v <= 127
                   for t, d, p, _, v in item["notes"])
        print(item["id"], len(item["notes"]), "notes", len(item["bars"])-1, "bars",
              len(item.get("graceNotes", [])), "ornaments", item.get("tempos", item["bpm"]))
        rows.append("window.SCORES.push(" + json.dumps(item, ensure_ascii=False, separators=(",", ":")) + ");")
    (ROOT / "data" / "other.js").write_text("\n".join(rows) + "\n", encoding="utf8", newline="\n")
