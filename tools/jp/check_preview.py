"""Compare the rendered WAVs to the arranged notes, not the studio recording."""
import json
import wave
from pathlib import Path
import numpy as np

root = Path(__file__).resolve().parents[2] / 'private'
versions = json.loads((root / 'jp-first-love.json').read_text(encoding='utf8'))['versions']
score = json.loads((root / '2322.json').read_text(encoding='utf8'))

def seconds(t):
    elapsed = 0
    ends = score['tempos'][1:] + [[score['bars'][-1], 0]]
    for (x, bpm), (y, _) in zip(score['tempos'], ends):
        elapsed += max(0, min(t, y) - x) * 60 / (bpm * score['ppq'])
    return elapsed

def check(mode, level):
    with wave.open(str(root / f'First-Love-{mode}.wav'), 'rb') as stream:
        rate = stream.getframerate()
        assert stream.getnchannels() == 1 and stream.getsampwidth() == 2
        audio = np.frombuffer(stream.readframes(stream.getnframes()), '<i2').astype(float)
    assert abs(len(audio) / rate - seconds(score['bars'][-1])) < 1 / rate
    assert np.max(np.abs(audio)) < 32767
    result = versions[level]['result']
    checked = 0
    for note in result['notes']:
        if note['role'] != 'melody':
            continue
        tick = note['tick']
        start = round(seconds(tick) * rate)
        end = min(round(seconds(tick + note['duration']) * rate), start + int(.18 * rate))
        block = audio[start:end]
        assert np.max(abs(block)) > 300, (mode, tick, 'silence')
        # The existing player takes up to 75 ms to slide into a note.
        if note.get('technique') == 'S' and len(block) > .125 * rate:
            block = block[round(.075 * rate):]
        spectrum = abs(np.fft.rfft(block * np.hanning(len(block)), n=16384))
        frequency = np.argmax(spectrum) * rate / 16384
        pitch = round(69 + 12 * np.log2(frequency / 440))
        assert pitch == note['pitch'], (mode, tick, pitch, note['pitch'])
        checked += 1
    assert checked == result['audit']['expected'] > 0
    print(mode, round(len(audio) / rate, 3), 'seconds,', checked, 'melody peaks matched')

if __name__ == '__main__':
    check('melody', 0)
    check('standard', 2)
