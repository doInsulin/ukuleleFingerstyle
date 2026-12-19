"""Run from project root. Optional positional arguments are numeric edition IDs."""
import hashlib,json,subprocess,sys
from pathlib import Path
from fetch import root,run,sheet
from compile import works,compile_score
import omr

def process(n):
    pages=[f'Number-{n}-{i}' for i in range(1,works[n][1]+1)]
    run(sheet,[k for k in pages if not (root/(k+'.png')).is_file()])
    digest=hashlib.sha256(Path(omr.__file__).read_bytes())
    for k in dict.fromkeys(['Number-2322-1',*pages]):
        image=root/(k+'.png')
        if not image.is_file() or not (root/(k+'.html')).exists():
            raise ValueError('missing sheet '+k)
        digest.update(image.read_bytes())
    marker=root/f'{n}.sha256'
    if not (marker.exists() and marker.read_text()==digest.hexdigest() and
            (root/f'{n}.json').exists() and (root/f'{n}.loc').exists()):
        omr.score(str(n))
        data=json.loads((root/f'{n}.json').read_text())
        if len(data)!=works[n][4]:
            raise ValueError(f'unexpected bar count {len(data)}')
        marker.write_text(digest.hexdigest())
    compile_score(n)

if __name__=='__main__':
    ids=list(dict.fromkeys(map(int,sys.argv[1:]))) or list(works)
    errors={}
    for n in ids:
        try:
            if not (root/'Number-2322-1.png').exists():sheet('Number-2322-1')
            process(n)
        except Exception as e:
            errors[n]=repr(e)
            print('FAILED',n,repr(e),flush=True)
    (root/'failures.json').write_text(json.dumps(errors,indent=2))
    if Path('private').exists():
        subprocess.run(['node','tools/jp/build.cjs'],check=True)
    if errors:sys.exit(1)
