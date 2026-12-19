"""Two-staff numbered notation. Pixel locations are retained for verification.
Run from the project root with Miniconda, numpy and opencv-python."""
import cv2 as cv,numpy as np,sys,json,collections,re
from pathlib import Path
from fetch import root
cv.setNumThreads(2)
def components(a):
    return cv.connectedComponentsWithStats(a)[2][1:].tolist()
def read(k):
    return cv.imread(str(root/(k+'.png')),0)
def template():
    sample=read('Number-2322-1')
    ink=(sample<175).astype('uint8')
    boxes=components(ink)
    def glyph(x,y):
        a,b,w,h,_=next(r for r in boxes if r[0]<=x<r[0]+r[2] and r[1]<=y<r[1]+r[3] and 33<=r[3]<=35)
        return ink[b:b+h,a:a+w]
    return [glyph(x,y) for x,y in [(1183,986),(265,790),(381,790),(319,790),(1260,671),(548,790),(764,740),(1539,790)]]
def page(k,templates):
    gray=read(k)
    if gray is None:raise ValueError(k)
    img=(gray<175).astype('uint8')
    boxes=components(img)
    lines=[(x,y,h) for x,y,w,h,_ in boxes if 3<=w<=8 and 84<=h<=110 and x>350]
    starts=[(x,y,h) for x,y,w,h,_ in boxes if 3<=w<=8 and x<290 and h>=168]
    rows=[]; locations=[]
    for left,top,h in starts:
        row=[]
        axes=[top+49,top+h-46]
        if k=='Number-3309-2' and top==2589:axes=[2715,3104]
        if '15692' in k or '16615' in k:
            ys=sorted(set(y+49 for x,y,t in lines if top+96<y<top+h-120))
            if ys:axes.append(ys[0])
        axes[1]=max(axes[1],min((y+49 for x,y,t in lines if top+95<y<top+h-32),key=lambda z:abs(z-axes[1]),default=axes[1]))
        for cy in axes:
            ends=sorted(set(x for x,y,_ in lines if abs(y+49-cy)<6))
            ends=[x for i,x in enumerate(ends) if not i or x-ends[i-1]>25]
            if not ends:break
            if ends[-1]<2100:ends.append(2196)
            nearby=[(x,y,w,h) for x,y,w,h,_ in boxes if abs(y+h/2-cy)<45 and 30<=h<=38 and w<29 and x>left+10]
            
            base=collections.Counter(y for x,y,w,h in nearby if h==34).most_common(1)
            
            baseline=base[0][0] if base else cy-17
            roi=img[baseline-3:baseline+38,:]
            digits=[]
            for d,pat in enumerate(templates):
                match=cv.matchTemplate(roi,pat,cv.TM_CCORR_NORMED)
                for b,a in zip(*np.where(match>.83)):
                    x=int(a)+pat.shape[1]//2+(2 if d==1 else 0)
                    if x>left+14 and not any(abs(x-r)<19 for r in ends):digits.append((float(match[b,a]),x,d))
            valid={}
            for prob,x,d in sorted(digits,reverse=True):
                if all(abs(x-u)>13 for u in valid):valid[x]=d
            for x,y,w,h,_ in boxes:
                if 21<=w<=27 and 3<=h<=6 and abs(y-baseline-15)<=3:valid[x+w//2]=-1
            region=[b for b in boxes if baseline-340<b[1]<baseline+115]
            bars=[]
            for l,r in zip([left]+ends,ends):
                bar=[]
                for x,d in sorted(valid.items()):
                    if not l+10<x<r-4:continue
                    if d<0:bar.append([x,4,[]]);continue
                    beams=sum(1 for a,b,w,h,_ in region if a<=x<a+w and 37<b-baseline<68 and w>=15 and h<8)
                    dotted=any(15<=a+w/2-x<=28 and 5<=w<=9 and 5<=h<=9 and abs(b-baseline-15)<=4 for a,b,w,h,_ in region)
                    duration=(6 if dotted else 4)/(2**beams)
                    ys=[baseline]
                    for y in sorted({b for a,b,w,h,_ in region if abs(a+w/2-x)<6 and 32<=h<=36 and 10<=w<=28 and b<baseline-30},reverse=True):
                        if ys[-1]-y>105 or y<baseline-330 or (cy!=axes[0] and y<axes[0]+65):break
                        ys.append(y)
                    notes=[]
                    for i,y in enumerate(ys):
                        if i:
                            scores=[cv.matchTemplate(img[y-2:y+37,x-16:x+17],p,cv.TM_CCORR_NORMED).max() for p in templates]
                            if max(scores)<.82:break
                            d=int(np.argmax(scores))
                        dots=[b+h/2 for a,b,w,h,_ in region if abs(a+w/2-x)<5 and 5<=w<=9 and 5<=h<=9]
                        def count(start,step):
                            c=0
                            while c<4 and any(abs(b-(start+c*step))<=3 for b in dots):c+=1
                            return c
                        above=count(y-12,-11)
                        below=count(y+48+(9*beams if i==0 else 0),11)
                        # One beam usually shifts the low octave by 9 pixels.
                        if beams and i==0 and not below:below=count(y+48+8*beams,11)
                        tied=bool(gray[y:y+34,x-11:x+11].min()>85)
                        sharp=any(11<=x-a<=34 and -29<b-y<-14 and 8<=w<=28 and 32<=h<=40 for a,b,w,h,_ in region)
                        notes.append([d,above-below,int(sharp),tied])
                    bar.append([x,duration,notes])
                bars.append(bar)
            if cy==axes[0]:locs=[[k,l,baseline,r] for l,r in zip([left]+ends,ends)]
            row.append(bars)
        if len(row)>=2:
            if len(row[0])!=len(row[1]):print(k,top,'inconsistent barlines')
            locations.extend(locs);rows.extend(zip(*row))
    return rows,locations
def show(bar):
    return ' '.join((''.join(('~' if t else '')+('#' if s else '')+str(d)+"'"*o+','*-o for d,o,s,t in ns) or '-')+':'+str(float(l)).rstrip('0').rstrip('.') for x,l,ns in bar)
def score(n):
    pars=template()
    out=[];locs=[]
    for f in sorted(root.glob('Number-'+n+'-*.html'),key=lambda x:int(x.stem.split('-')[-1])):
        if not f.with_suffix('.png').exists():print('missing',f);break
        rows,loc=page(f.stem,pars);locs.extend(loc)
        if not rows:print('unreadable',f);break
        out.extend(rows)
    (root/(n+'.loc')).write_text(json.dumps(locs))
    (root/(n+'.json')).write_text(json.dumps(out))
    with (root/(n+'.txt')).open('w') as f:
        for j,row in enumerate(out):
            print(j+1,*[sum(x[1] for x in b) for b in row],*(show(b)+' |' for b in row),file=f)
    print(n,len(out),collections.Counter(tuple(sum(x[1] for x in b) for b in row) for row in out).most_common(5))
if __name__=='__main__':
    for n in sys.argv[1:]:score(n)




