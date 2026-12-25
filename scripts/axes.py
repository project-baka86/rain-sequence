"""Public chart statistics only. Usage: python3 scripts/axes.py [song limit]."""
import subprocess, html, json, pathlib, re, sys, time, unicodedata, urllib.request
from concurrent.futures import ThreadPoolExecutor
base='https://critlog.me/en/maimai/songs'
def get(url):
    return subprocess.check_output(["curl","-fsSL","--max-time","15",url],text=True)
def norm(x):
    return ''.join(unicodedata.normalize('NFKC',x).casefold().split())
links={}
for kind,number,body in re.findall(r'data-type="(dx|std)"[^>]*>\s*<a class="song-row" href="/en/maimai/songs/(\d+)"(.*?)</a>',get(base),re.S):
    title=re.search('<strong[^>]*>(.*?)</strong>',body,re.S)
    if title:links[norm(html.unescape(re.sub('<[^>]*>','',title[1]))),kind]=number
print('Links',len(links),flush=True)
songs=json.load(open('server/songs.json'))
jobs={}
for s in songs:
    for k,t in [('dx','dx'),('standard','std')]:
        num=links.get((norm(s['title']),t))
        if num and s['id']<10000 and s['difficulties'][k]:
            jobs.setdefault(num,[]).append((s['id'],k,t,max(c['level_value'] for c in s['difficulties'][k])))
def one(num):
    time.sleep(.5)
    try:page=get(base+'/'+num)
    except Exception:return {}
    result={}
    for raw in re.findall(r'<script[^>]*data-panel-data[^>]*>(.*?)</script>',page,re.S):
        d=json.loads(raw)
        for ident,k,t,_ in jobs[num]:
            for idx,diff in [(3,'master'),(4,'remaster')]:
                if d.get('meta',{}).get('key')!=num+':'+t+':'+diff:continue
                sec=re.search('id="ss-tendency-h-'+num+'-'+t+'-'+diff+'"(.*?)</section>',page,re.S)
                if not sec:continue
                axes=re.search('Chart profile hexagon: Burst ([.0-9]+), Tapping ([.0-9]+), Slides ([.0-9]+), Rhythm ([.0-9]+), Stamina ([.0-9]+), Reading ([.0-9]+)',sec[1])
                if not axes:continue
                votes=re.search(r'([\d,]+)\s*votes',sec[1])
                bands=[]
                for row in d.get('rows',[]):
                    c=row.get('cell') or {}
                    if c.get('ready'):bands.append([row['from'] or 0,row['to'] or 99999,c['median'],c['q1'],c['q3']])
                if bands:result[f'{ident}/{k}/{idx}']=[list(map(float,axes.groups())),int(votes[1].replace(',','')) if votes else 0,bands]
    return result
out=pathlib.Path('src/axes.json')
result={}
ids=sorted(jobs,key=lambda i:-max(x[3] for x in jobs[i]))[:int(sys.argv[1]) if len(sys.argv)>1 else None]
with ThreadPoolExecutor(3) as pool:
    for n,item in enumerate(pool.map(one,ids)):
        result.update(item)
        if n%30==0:print(n,len(result),flush=True)
if not result:raise ValueError('No profiles returned')
out.write_text(json.dumps(result,separators=(',',':')))
