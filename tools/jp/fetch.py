"""Download only publicly linked free notation pages for local practice."""
from pathlib import Path
import subprocess,sys,concurrent.futures as cf,re,time
from urllib.parse import urljoin
from bs4 import BeautifulSoup
root=Path('.work/jp')
root.mkdir(parents=True,exist_ok=True)
def get(url,name):
    f=root/name
    if f.exists():return f.read_bytes()
    for i in range(2):
        result=subprocess.run(['curl.exe','-fsSL','--connect-timeout','11','--max-time','18',url],capture_output=True)
        if result.returncode==0 and len(result.stdout)>400:
            f.write_bytes(result.stdout)
            (root/(name+'.url')).write_text(url,encoding='utf8')
            return result.stdout
        if b'403' in result.stderr or b'404' in result.stderr:break
        time.sleep(1)
    raise ValueError((url,result.stderr[:110]))
def run(fn,args):
    with cf.ThreadPoolExecutor(5) as pool:
        for task in cf.as_completed([pool.submit(fn,k) for k in args]):
            if task.exception():print(task.exception(),flush=True)
def sheet(k):
    url='https://www.everyonepiano.com/'+k+'.html'
    doc=BeautifulSoup(get(url,k+'.html'),'html.parser')
    links=[urljoin(url,a['src']) for a in doc.select('img[src]') if 'pianomusic' in a['src']]
    print(k,flush=True)
    for link in links:
        if re.search(r'-[wj]-b-\d+\.',link):get(link,k+'.png');break
if __name__=='__main__':run(sheet,sys.argv[1:])


