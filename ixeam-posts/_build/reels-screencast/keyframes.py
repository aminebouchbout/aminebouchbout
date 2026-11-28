import json,subprocess,sys
d=sys.argv[1]; names=sys.argv[2:]
r=json.load(open(f'{d}/rec.json')); fr=r['frames']; t0=r['t0']
mk={m['name']:m['t'] for m in r['marks']}
def at(t):
    best=fr[0]
    for f in fr:
        if f['t']<=t: best=f
    return f"{d}/{best['file']}"
picks=[]
for n in names:
    nm,off=(n.split('@')+['0'])[:2]; picks.append(at(mk[nm]+float(off)))
args=[];[args.extend(['-i',p]) for p in picks]
k=len(picks); cols=2
fc=';'.join(f'[{i}]scale=1280:800[s{i}]' for i in range(k))+';'+''.join(f'[s{i}]' for i in range(k))+f"xstack=inputs={k}:layout="+'|'.join(f'{(i%cols)*1280}_{(i//cols)*800}' for i in range(k))
subprocess.run(['ffmpeg','-loglevel','error','-y',*args,'-filter_complex',fc,'-q:v','4',f'{d}/check.jpg'])
