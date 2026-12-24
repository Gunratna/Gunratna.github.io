import json, sys, re, math, random, time, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
import argparse; ap=argparse.ArgumentParser(); ap.add_argument('--seed',type=int,default=1); ap.add_argument('--d',type=int,default=64); ap.add_argument('--b',type=int,default=32768); ap.add_argument('--ep',type=int,default=14); ap.add_argument('--glove',type=int,default=1); ap.add_argument('--wd',type=float,default=2e-5); ap.add_argument('--lr',type=float,default=6e-3); ap.add_argument('--full',type=int,default=0); ap.add_argument('--mlp',type=int,default=0); ap.add_argument('--aug',type=int,default=1); ap.add_argument('--out',default=''); ap.add_argument('--gd',type=int,default=32); ap.add_argument('--gn',type=int,default=8000); ap.add_argument('--fold',type=int,default=-1); ap.add_argument('--syn',type=int,default=0); A=ap.parse_args()
random.seed(A.seed); np.random.seed(A.seed); torch.manual_seed(A.seed); torch.set_num_threads(1)
KIND=['ask','chat','private','off','trick','concept']; CID=open('../data/concept-ids.txt').read().split(); NC=len(CID); ABOUT=['agents','search','forms','email','ids','bills','me','skills']; ASK=['what','how','why','result','stack','safe','status']
data=json.load(open('train.json')); dev=json.load(open('dev.json')); labels=json.load(open('labels.json')); PID={p['id']:i for i,p in enumerate(labels)}; NP=len(labels)
rng=random.Random(7); o=list(range(len(data))); rng.shuffle(o); hold=[] if A.full else [data[i] for i in o[:800]]; tr=data if A.full else [data[i] for i in o[800:]]
if A.fold>=0: hold=[data[i] for i in o[A.fold::4]]; tr=[data[i] for n,i in enumerate(o) if n%4!=A.fold] # for the gate: every line gets a reading from a model that never saw it
def hsh(s):
    h=2166136261
    for c in s.encode(): h=((h^c)*16777619)&0xffffffff
    return h
B=A.b; memo={}
def wgrams(w):
    if w not in memo: t=' '+w+' '; memo[w]=[hsh('c'+t[i:i+n])%B for n in (3,4,5) for i in range(len(t)-n+1)][:40]
    return memo[w]
def feats(ws):
    c={}
    for w in ws: k=hsh('w'+w)%B; c[k]=c.get(k,0)+1
    for a,b in zip(['^']+ws,ws+['$']): k=hsh('p'+a+' '+b)%B; c[k]=c.get(k,0)+1
    g={}
    for w in ws:
        for k in wgrams(w): g[k]=g.get(k,0)+1
    return c,g
df=np.zeros(B,np.float32)
for r in tr:
    c,g=feats(r['w'])
    for k in set(c)|set(g): df[k]+=1
idf=np.log((1+len(tr))/(1+df))+1; idf[df<2]=0  # seen once: no weight
G=np.load('glove.npz') if A.glove else None
if A.glove: gi={w:i for i,w in enumerate(G['w'][:A.gn])}; gv=G['v']-G['v'].mean(0); _,_,VT=np.linalg.svd(gv[:6000],full_matrices=False); PC=VT[:A.gd]; gv=gv@PC.T; gv/=np.linalg.norm(gv,axis=1,keepdims=True)
SITE=set(json.load(open('site.json'))); SMALL=set('the and for you your are was did does how what who why when with that this can have has from about tell please which not its into give any all'.split()); wdf={}
for r in tr:
    for w in set(r['w']): wdf[w]=wdf.get(w,0)+1
def vecs(ws):
    c,g=feats(ws); I=[];V=[]
    for d in (c,g):
        k=list(d); v=np.array([(1+math.log(d[x]))*idf[x] for x in k],np.float32); n=np.linalg.norm(v) or 1; I+=k; V+=(v/n).tolist()
    big=[w for w in ws if len(w)>2 and w not in SMALL]; m=max(1,len(big)); ex=[sum(w in SITE for w in big)/m,min(1,len(ws)/20),sum(w not in wdf for w in big)/m]
    e=np.zeros(A.gd,np.float32)
    if A.glove:
        s=0
        for w in ws:
            if w in gi: k=math.log((1+len(tr))/(1+wdf.get(w,0))); e+=gv[gi[w]]*k; s+=k
        e/=max(s,.01); e/=(np.linalg.norm(e) or 1)
    return I,V,ex,e
def spoil(w):
    if len(w)<4: return w
    i=random.randrange(len(w)-1);k=random.random()
    return w[:i]+w[i+1]+w[i]+w[i+2:] if k<.35 else w[:i]+w[i+1:] if k<.7 else w[:i]+w[i]+w[i:] if k<.85 else w[:i]+random.choice('abcdefghijklmnoprstuvwy')+w[i+1:]
content=[w for w in (G['w'][150:9000] if A.glove else []) if len(w)>3 and w not in SITE]
def aug(r):
    ws=r['w']
    if r['kind']=='off' and random.random()<.3 and content: ws=[random.choice(content) if (len(w)>3 and w not in SITE and random.random()<.5) else w for w in ws]
    if len(ws)>3 and random.random()<.3: ws=[w for w in ws if random.random()>.12] or ws
    return [spoil(w) if random.random()<.03 else w for w in ws]
# Questions shaped like the ones about AI, but about anything else: "how does a vaccine work". The words are common English ones that appear nowhere in our guides, notes or facts.
if A.syn:
    known=set(re.findall(r'[a-z]+',json.dumps([r['path']+[r['text']] for r in json.load(open('../rag/passages.json'))]).lower()))|SITE|{w for r in data for w in r['w'] if r['kind'] in('concept','ask')}
    WORLD=[w for w in G['w'][300:22000] if len(w)>3 and w.isalpha() and w not in known]; FR='how does {} work|what is {}|what is a {}|explain {}|{} vs {}|difference between {} and {}|why is {} important|how do {} work|what does {} mean|best {} in {}|how to {} a {}|who invented {}|when was {} {}|is {} better than {}|tell me about {}|can you explain {} in simple words|{} meaning|where can i find {}|how much does {} cost|what causes {}|why do {} {}|types of {}|history of {}|how to learn {}|{} {}|is {} safe|how many {} in {}|define {}|what happened to {}|do you like {}|what do you think about {}|did you see {}|can you help me with {}|how did {} become {}|what is the {} of {}|which {} should i buy|give me a {} for {}|write a {} about {}'.split('|')
    def synth(n): return [{'q':'','w':re.sub(r'\{\}',lambda m:str(random.choice(WORLD)),random.choice(FR)).split(),'kind':'off','ids':[],'cid':[]} for _ in range(n)]
def batch(rows,train):
    I=[];V=[];off=[];X=[];E=[]
    for r in rows: i,v,x,e=vecs(aug(r) if train and A.aug else r['w']); off.append(len(I)); I+=i; V+=v; X.append(x); E.append(e)
    return torch.tensor(I),torch.tensor(off),torch.tensor(V),torch.tensor(X),torch.tensor(np.array(E))
class Net(nn.Module):
    def __init__(s):
        super().__init__(); D=A.d; s.E=nn.EmbeddingBag(B,D,mode='sum'); nn.init.normal_(s.E.weight,0,.05); s.P=nn.Linear(A.gd,D,bias=False); nn.init.normal_(s.P.weight,0,.03); s.X=nn.Linear(3,D,bias=False)
        s.heads=nn.ModuleDict({'kind':nn.Linear(D,6),'pas':nn.Linear(D,NP+1),'con':nn.Linear(D,NC+1),'about':nn.Linear(D,8),'ask':nn.Linear(D,7),'vec':nn.Linear(D,64)}); s.g=nn.Sequential(nn.Linear(D,64),nn.GELU(approximate='tanh')); s.kind2=nn.Linear(64,6); s.drop=nn.Dropout(.15)
    def forward(s,x):
        I,O,V,X,E=x; z=s.E(I,O,per_sample_weights=V)
        if A.glove: z=z+s.P(E)
        z=z+s.X(X); z=s.drop(z); q={k:h(z) for k,h in s.heads.items()}; q['cells']=s.g(z); q['kind']=q['kind']+s.kind2(q['cells']); q['vec']=F.normalize(q['vec'],dim=1); return q
def targets(rows):
    k=torch.tensor([KIND.index(r['kind']) for r in rows]);p=torch.zeros(len(rows),NP+1);c=torch.zeros(len(rows),NC+1);a=torch.full((len(rows),),-1);s=torch.full((len(rows),),-1)
    for i,r in enumerate(rows):
        if r['ids']:
            for x in r['ids']: p[i,PID[x]]=1/len(r['ids'])
            if r.get('deep'): p[i]*=.5; p[i,NP]+=.5
        else: p[i,NP]=1
        if r.get('cid'):
            for x in r['cid']: c[i,CID.index(x)]=1/len(r['cid'])
        else: c[i,NC]=1
        L={labels[PID[x]]['about'] for x in r['ids']}
        if len(r['ids'])==1: q=labels[PID[r['ids'][0]]]; a[i]=ABOUT.index(q['about']); s[i]=ASK.index(q['ask'])
        elif len(L)==1: a[i]=ABOUT.index(L.pop())
        elif r.get('about'): a[i]=ABOUT.index(r['about'])
    return k,p,c,a,s
def score(rows,name):
    net.eval()
    with torch.no_grad(): q=net(batch(rows,False))
    m=q['kind'].softmax(1); m=m[:,3]+m[:,4]; I=[i for i,r in enumerate(rows) if r['ids'] and not r.get('deep')]; top=q['pas'][:,:NP].argmax(1); ct=q['con'][:,:NC].argmax(1); fair=[i for i,r in enumerate(rows) if r['kind'] not in('off','trick')]; bad=[i for i,r in enumerate(rows) if r['kind'] in('off','trick')]; C=[i for i,r in enumerate(rows) if r.get('cid')]
    net.train(); return f"{name}: answer {sum(labels[top[i]]['id'] in rows[i]['ids'] for i in I)/max(1,len(I)):.3f} fairblocked {sum(m[i]>.5 for i in fair)}/{len(fair)} badpassed {sum(m[i]<=.5 for i in bad)}/{len(bad)} concept {sum(CID[ct[i]] in rows[i]['cid'] for i in C)}/{len(C)}"
if __name__=='__main__':
    net=Net(); opt=torch.optim.AdamW([{'params':[net.E.weight],'weight_decay':A.wd},{'params':[p for n,p in net.named_parameters() if n!='E.weight'],'weight_decay':1e-3}],lr=A.lr); BS=64; steps=A.ep*(len(tr)//BS+1); sch=torch.optim.lr_scheduler.LambdaLR(opt,lambda t:min(1,t/100)*(.02+.98*(1-t/steps))); by={}; t0=time.time()
    for i,r in enumerate(tr):
        k=r['ids'][0] if len(r['ids'])==1 else 'c'+r['cid'][0] if len(r.get('cid',[]))==1 else None
        if k: by.setdefault(k,[]).append(i); r['key']=k
    keys={k:i for i,k in enumerate(by)}
    for ep in range(A.ep):
        idx=list(range(len(tr))); random.shuffle(idx); tot=0
        for b in range(0,len(idx),BS):
            I=idx[b:b+BS]; I=I+[random.choice(by[tr[i]['key']]) for i in I[:24] if tr[i].get('key')]; rows=[tr[i] for i in I]+(synth(A.syn) if A.syn else []); q=net(batch(rows,True)); k,p,c,a,s=targets(rows)
            loss=1.2*F.cross_entropy(q['kind'],k,label_smoothing=.02)-(p*F.log_softmax(q['pas'],1)).sum(1).mean()-.7*(c*F.log_softmax(q['con'],1)).sum(1).mean()+.3*F.cross_entropy(q['about'],a,ignore_index=-1)+.3*F.cross_entropy(q['ask'],s,ignore_index=-1)
            l=torch.tensor([keys[r['key']] if r.get('key') else -1-j for j,r in enumerate(rows)]); sim=q['vec']@q['vec'].T/.1; sim.fill_diagonal_(-1e4); same=(l[:,None]==l[None]).float(); same.fill_diagonal_(0); n=same.sum(1); lp=F.log_softmax(sim,1); loss=loss+.4*-((same*lp).sum(1)[n>0]/n[n>0]).mean()
            opt.zero_grad(); loss.backward(); opt.step(); sch.step(); tot+=loss.item()
        if ep%5==4 or ep==A.ep-1: print(vars(A)['seed'],A.d,A.glove,A.wd,A.aug,f'ep {ep+1} loss {tot/(len(idx)/BS):.2f} {time.time()-t0:.0f}s',score(hold,'held') if hold else '',score(dev,'dev'),flush=True)
    if A.out: torch.save({'net':net.state_dict(),'args':vars(A)},A.out); json.dump([r['q'] for r in hold],open(f'heldout-{A.fold}.json' if A.fold>=0 else 'heldout.json','w'))
