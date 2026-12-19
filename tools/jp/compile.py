"""Convert checked numbered scores to tick-domain notes for local practice.
Bar and tuplet annotations refer to printed bar numbers, not guessed loops."""
from pathlib import Path
from fractions import Fraction
import json,sys
from copy import deepcopy
from fetch import root
# id, page count, tonic on the printed staff, quarter tempo, last included bar, author
works={
 2322:('first-love',5,67,88,96,'宇多田ヒカル'),
 15692:('ram-wire',7,60,92,96,'ユーズ／Monch／RYLL'),
 234:('yuki',6,59,68,99,'松本良喜'),
 3776:('only-human',6,59,80,82,'松尾潔／田中直'),
 3309:('flavor',5,62,96,90,'宇多田ヒカル'),
 2941:('sakura',5,63,84,84,'川江美奈子'),
 6517:('hanamizuki',7,66,70,94,'マシコタツロウ'),
 16615:('hitomi',7,63,70,79,'平井堅'),
 3099:('nada',4,65,76,80,'BEGIN'),
 1740:('planetarium',3,65,96,58,'大塚愛'),
 4872:('march9',3,63,76,60,'藤巻亮太'),
 3100:('konayuki',4,67,69,75,'藤巻亮太'),
 16620:('itoshiki',3,67,77,56,'平井堅'),
 4293:('sena',3,67,72,32,'CAGNET')}
# Written repeats, first/second endings and D.S. al Coda. Closed intervals.
routes={2941:[(1,32),(5,27),(33,84)],16615:[(1,44),(17,35),(45,79)],
        1740:[(1,40),(25,37),(41,58)]}
key_changes={2322:{74:68},2941:{42:61,49:63,65:64},16615:{47:60,54:63}}
def correct(n,i,row):
    a,b=row[:2]
    def tuplet(notes,beats):
        total=sum(x[1] for x in notes)
        for x in notes:x[1]=Fraction(x[1])*beats/total
    if n==2322:
        # Rolled chord partly joined to the wavy sign, confirmed by the tied
        # notes on the next page. The last bar in the number edition is blank.
        if i==56:a[-1][2]=[[5,1,0,False],[7,1,0,False],[2,2,0,False],[5,2,0,False]]
        # Small leading notes borrow time from the previous note/rest.
        grace={5:(4,[(2,0)]),6:(3,[(7,-1)]),30:(4,[(7,0)]),61:(4,[(1,0),(2,0)])}
        if i in grace:
            pos,ornaments=grace[i]
            step=.5/len(ornaments)
            a[pos-1][1]-=.5
            a[pos:pos]=[[0,step,[[d,o,0,False]]] for d,o in ornaments]
        if i==58:b[1][2]=[p for p in b[1][2] if p[0]]
    if n==15692:
        if i in (24,53):tuplet(a[-3:],4)
        if i in (25,54):tuplet(a[:3],4)
        if i==64:row[2][-2][1]+=1 # sustain through the remaining sixteenth
    if n==234:
        if i==10 and sum(x[1] for x in a)==20:a.pop();b.pop() # repeat sign
        if i in (29,30,34,35,59,60,64,65,78,79,83,84,88,89,98):tuplet(a[-3:],4)
        if i==40:tuplet(a[2:5],1)
        if i==98:tuplet(b[1:4],4);tuplet(b[4:7],4)
        if i==99:tuplet(a[:3],4)
    if n==3776:
        if i in (27,29,54,56,72,74):tuplet(a[-3:],4)
        if i in (32,59,77):tuplet(a[2:5],4)
    if n==2941:
        if i==35:tuplet(a[-6:],8)
        if i==42:
            tuplet(a[2:8],4)
            a[5][2][0][2]=1
            a[8][2][-1][2]=0 # natural sign
            a[-2][2]=[[6,-1,0,True],[2,0,0,True],[6,0,0,True]]
            a[-1][2]=[[6,-1,0,False],[2,0,0,False],[5,0,0,False]]
        if i==44:tuplet(a[1:4],4)
    if n==3099 and i==4:
        tuplet(a[-7:],4)
        a[-1][2][0][2]=1
    if n==3100 and i in (21,37,51):
        next(x for x in a if x[1]==6)[1]=7 # double dot
    if n==3309 and i in (10,12,38,40,80):tuplet(a[:3],8)
    if n==6517 and i==48 and len(a)==28:
        a.append([0,2,[[1,2,0,False]]]) # upper tonic touches the barline
    if n==6517 and i in (89,90,91,92):tuplet(a[3:6],2)
    if n==16620 and i==53:tuplet(a[:3],8);tuplet(a[3:],8)
    if n==16615 and i==28:row[2][-1][1]=2
    if n==16615 and i==45:
        for staff in row:staff.pop(0) # end repeat barline
    if n==16615 and i==55:tuplet(row[2][-6:],4)
    size=sum(x[1] for x in a)
    assert (size in (8,12,16) or (n,i,size)==(4293,29,20)) and all(sum(x[1] for x in staff)==size for staff in row),(i,[sum(x[1] for x in s) for s in row])
    return int(size)
def attacks(staff,tonic,start):
    events=[]
    tick=start
    for _,dur,notes in staff:
        end=tick+round(dur*168)
        if not notes:
            if events:events[-1][1]=end
        else:
            chord=[]
            for d,o,acc,tied in notes:
                if not d:continue
                p=tonic+[0,2,4,5,7,9,11][d-1]+o*12+acc
                chord.append((p,tied))
            events.append([tick,end,chord])
        tick=end
    return events
def trace(events,anchors):
    # Follow voice continuity through broken chords and paired inner voices.
    # Score notated ties, movement, repeated tones and register jointly.
    path=[]
    for t,end,chord in events:
        if not chord:continue
        states=[]
        for j,(p,tied) in enumerate(chord):
            if t in anchors and p!=anchors[t]:continue
            salience=(len(chord)-1-j)*2.7
            if not path:states.append((salience,p,t,end,None));continue
            def edge(prev):
                gap=abs(p-prev[1])
                cost=gap*.11+max(0,gap-5)*.45
                if prev[3]<t:cost*=.45
                if tied:cost+=-4 if p==prev[1] else 6
                if prev[4] and gap>6 and prev[4][1]==p:cost+=1
                return prev[0]+cost
            prev=min(path,key=edge)
            states.append((edge(prev)+salience,p,t,end,prev))
        path=states
    item=min(path,key=lambda x:x[0])
    lead={}
    while item:
        _,pitch,t,end,item=item
        lead[t]=pitch
    return lead
def compile_score(n):
    slug,pages,key,bpm,count,author=works[n]
    raw=json.loads((root/f'{n}.json').read_text())
    if len(raw)<count:raise ValueError('incomplete pages')
    bars=[0];meters=[];tempos=[[0,bpm]];keys=[];tracks=[[],[],[]];main=[]
    anchors={};breaks=[]
    order=[i for start,stop in routes.get(n,[(1,count)]) for i in range(start,stop+1)]
    for i in order:
        row=deepcopy(raw[i-1])
        t=bars[-1]
        size=correct(n,i,row)
        if not meters or meters[-1][1]!=size//4:meters.append([t,size//4,4])
        if i in key_changes.get(n,{}):key=key_changes[n][i]
        if i==1 or i in key_changes.get(n,{}):keys.append([t,'C Db D Eb E F F# G Ab A Bb B'.split()[key%12]])
        if n==2322 and i in (79,92,94):tempos.append([t,{79:70,92:80,94:70}[i]])
        if n==3099 and i==78:tempos.append([t,59])
        if n==6517 and i in (56,57):tempos.append([t,20 if i==56 else bpm])
        bars.append(t+size*168)
        lanes=[attacks(s,key,t) for s in row]
        solo=2 if (n==15692 and i in (1,2,3,4,35,36,63,64) or n==16615 and (i<=4 or 38<=i<=40 or i>=75)) else 0
        voice=lanes[solo][:]
        if n==2322:
            # Choose the printed inner part under the right-hand descant.
            # Indices are onset and chord member, not generated pitches.
            picks={14:{6:-1},22:{4:-1},24:{4:-1},36:{0:-1},
                   43:{1:-1,2:1,4:1},44:{4:1,6:1},45:{4:1,6:1},
                   47:{4:0,6:0},48:{4:1,6:1},56:{4:-1},
                   59:{0:1,2:1},60:{1:1,3:1,5:1},61:{0:2,7:1},
                   62:{0:2,1:2,3:2},71:{0:-1},86:{1:-1,2:-1},91:{0:-1}}
            for j,k in picks.get(i,{}).items():
                anchors[voice[j][0]]=voice[j][2][k][0]
            if 43<=i<=45 or i in (47,48):
                voice.pop(3 if i==43 else 5)
            cuts={5:[2],16:[1],36:[2],37:[2],50:[1],51:[0],71:[2],73:[6,9],84:[5,8],86:[3],92:[2],93:[2]}
            breaks.extend(voice[j][0] for j in cuts.get(i,[]))
        if n==3099 and i==4:breaks.append(voice[-7][0])
        # Separate inner broken-chord fills from the rapid piano flourishes.
        if (n,i) in ((4293,21),(4293,29),(2941,46)):
            voice=[voice[0],*voice[1::2]]
        main.extend(voice)
        for j,ev in enumerate(lanes):tracks[j].extend(ev)
    lead=trace(main,anchors)
    result=[]
    for lane,events in enumerate(tracks):
        last={}
        for t,end,chord in events:
            for p,tied in chord:
                ismain=lead.get(t)==p and (lane==0 or lane==2 and any(t==m[0] and chord is m[2] for m in main))
                if tied and p in last and last[p][0]+last[p][1]==t:
                    last[p][1]=end-last[p][0]
                    continue
                note=[t,end-t,p,0 if ismain else lane+1,100 if ismain else 64]
                last[p]=note
                result.append(note)
    # Collapse unison doublings only, retaining the principal staff.
    seen=set();notes=[]
    for note in sorted(result,key=lambda x:(x[0],x[3],-x[1])):
        t,d,p,tr,v=note
        if (t,p) in seen:continue
        notes.append(note);seen.add((t,p))
    # Check that the stitched line contains no unintentional polyphony.
    solo=[x for x in notes if not x[3]]
    assert all(a[0]+a[1]<=b[0] for a,b in zip(solo,solo[1:])),slug
    meta=dict(id='jp-'+slug,ppq=672,meter=meters[0][1:],meters=meters,tempos=tempos,bpm=bpm,keys=keys,bars=bars,notes=notes,
      composer=author,melodyTrack=0,phraseTicks=breaks,localEdition=True,featuredMelody=True,entryName='入门',
      file=f'private/{n}.json',source='人人钢琴网 · '+str(n)+(' · Ricks Wong 编配' if n==2322 else ''),
      license='原曲及底本版权归各权利人所有',licenseUrl='https://www.everyonepiano.cn/Single-privacypolicy.html',
      url=f'https://www.everyonepiano.com/Number-{n}-1.html',
      printedBars=order,range='完整底本 · '+str(len(order))+' 小节',
      credit='简谱光学识别与 High G 编配。'+('已按底本展开反复。' if n in routes else '')+'未与原版录音逐音核对。')
    output=Path('private');output.mkdir(exist_ok=True)
    (output/f'{n}.json').write_text(json.dumps(meta,ensure_ascii=False),encoding='utf8')
    print(slug,len(solo),'melody notes',len(notes),'total')
if __name__=='__main__':
    for n in list(map(int,sys.argv[1:])) or works:
        try:compile_score(n)
        except Exception as err:print('FAILED',n,repr(err))
