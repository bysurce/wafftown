import numpy as np, gzip, json, os, subprocess, scipy.sparse as sp
from PIL import Image, ImageFilter
D='anny_x/anny/data/mpfb2/'
V=[];VT=[];F=[];FT=[];FG=[];g=''
for l in open(D+'3dobjs/base.obj'):
    t=l.split()
    if not t: continue
    if t[0]=='v': V.append([float(x) for x in t[1:4]])
    elif t[0]=='vt': VT.append([float(x) for x in t[1:3]])
    elif t[0]=='g': g=t[1]
    elif t[0]=='f':
        q=[x.split('/') for x in t[1:]]; F.append([int(x[0])-1 for x in q]); FT.append([int(x[1])-1 if len(x)>1 and x[1] else 0 for x in q]); FG.append(g)
V=np.array(V);VT=np.array(VT);FG=np.array(FG)
def target(n):
    d=np.zeros_like(V)
    for l in gzip.open(D+'targets/macrodetails/'+n+'.target.gz','rt'):
        if l[0]=='#' or not l.strip(): continue
        a=l.split(); d[int(a[0])]=[float(x) for x in a[1:4]]
    return d
def body(sex,age,mus,wt,ideal,h):
    p=V+target(f'african-{sex}-{age}')
    for m,a in mus.items():
        for w,b in wt.items():
            p=p+a*b*target(f'universal-{sex}-{age}-{m}muscle-{w}weight')
            if ideal: p=p+a*b*ideal*target(f'proportions/{sex}-{age}-{m}muscle-{w}weight-idealproportions')
    return p,h
SPEC={'fit':body('male','young',{'max':.55,'average':.45},{'average':1},.7,1.82),'man':body('male','young',{'average':1},{'average':.85,'max':.15},.45,1.76),'big':body('male','young',{'average':.7,'max':.3},{'average':.3,'max':.7},.2,1.78),
 'elder':body('male','old',{'average':1},{'average':.55,'max':.45},.3,1.74),'lady':body('female','young',{'average':1},{'average':1},.8,1.68),'madam':body('female','young',{'average':1},{'average':.35,'max':.65},.5,1.67)}
jw=json.load(open(D+'rigs/standard/weights.game_engine.json')); jw=jw.get('weights',jw); BN=list(jw.keys()); W=np.zeros((len(V),len(BN)))
for k,n in enumerate(BN):
    for i,w in jw[n]:
        if i<len(V): W[i,k]=w
W/=np.maximum(W.sum(1,keepdims=True),1e-9); bi={n:k for k,n in enumerate(BN)}
grp={}
for f,gn in zip(F,FG): grp.setdefault(gn,set()).update(f)
J=lambda p,n: p[list(grp['joint-'+n])].mean(0)
def rot(ax,a):
    ax=np.array(ax,float);ax/=np.linalg.norm(ax);K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]);return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
def between(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);c=np.cross(a,b);s=np.linalg.norm(c);return np.eye(3) if s<1e-8 else rot(c,np.arctan2(s,a@b))
def about(Rm,c): M=np.eye(4);M[:3,:3]=Rm;M[:3,3]=c-Rm@c;return M
BONES=['hips','spine','chest','neck','head','armR','foreR','handR','armL','foreL','handL','legR','shinR','footR','legL','shinL','footL']
MAP={'root':0,'Root':0,'pelvis':0,'spine_01':1,'spine_02':1,'spine_03':2,'neck_01':3,'head':4}
for s,o in (('r',5),('l',8)):
    MAP.update({f'clavicle_{s}':2,f'upperarm_{s}':o,f'lowerarm_{s}':o+1,f'hand_{s}':o+2}); q=11 if s=='r' else 14; MAP.update({f'thigh_{s}':q,f'calf_{s}':q+1,f'foot_{s}':q+2,f'ball_{s}':q+2})
W17=np.zeros((len(V),17))
for n,k in bi.items():
    t=MAP.get(n)
    if t is None: t=7 if n.endswith('_r') else 10 if n.endswith('_l') else 0
    W17[:,t]+=W[:,k]
LEG={}
def pose(p,h):
    M=[np.eye(4) for _ in BN]
    for s in 'lr':
        sg=1 if s=='l' else -1; sh,el,wr=J(p,s+'-shoulder'),J(p,s+'-elbow'),J(p,s+'-hand')
        A=about(between(el-sh,np.array([sg*.13,-1,-.03])),sh); d=A[:3,:3]@(wr-el); B=A.copy(); B=about(between(d,np.array([sg*.06,-1,.13])),(A@np.append(el,1))[:3])@A
        H=B.copy(); wr2=(B@np.append(wr,1))[:3]; k=(B@np.append(J(p,s+'-finger-3-1'),1))[:3]; H=about(between(k-wr2,np.array([sg*.02,-1,.1])),wr2)@B
        M[bi['upperarm_'+s]]=A;M[bi['lowerarm_'+s]]=B;M[bi['hand_'+s]]=H
        kn=[(H@np.append(J(p,f'{s}-finger-{f}-1'),1))[:3] for f in (2,5)]; ax=kn[1]-kn[0]
        # curl direction: towards the palm (body side)
        for fi,nm in ((2,'index'),(3,'middle'),(4,'ring'),(5,'pinky')):
            T=H
            for q,ang in ((1,.42+.06*fi),(2,.62),(3,.42)):
                c=(T@np.append(J(p,f'{s}-finger-{fi}-{q}'),1))[:3]; tip=(T@np.append(J(p,f'{s}-finger-{fi}-{q+1}'),1))[:3]
                best=min((ang,-ang),key=lambda a:sg*((rot(ax,a)@(tip-c))[0])); T=about(rot(ax,best),c)@T; M[bi[f'{nm}_0{q}_{s}']]=T
        for q in (1,2,3): M[bi[f'thumb_0{q}_{s}']]=H
    for s in 'lr':
        sg=1 if s=='l' else -1; hp,kn,an=J(p,s+'-upper-leg'),J(p,s+'-knee'),J(p,s+'-ankle'); d=kn-hp; A=about(between(d,np.array([sg*.012*np.linalg.norm(d),d[1],d[2]])),hp); k2=(A@np.append(kn,1))[:3]; e=A[:3,:3]@(an-kn); B=about(between(e,np.array([sg*.01*np.linalg.norm(e),e[1],(an-kn)[2]])),k2)@A
        a2=(B@np.append(an,1))[:3]; Fm=np.eye(4); Fm[:3,3]=a2-an; M[bi['thigh_'+s]]=A;M[bi['calf_'+s]]=B;M[bi['foot_'+s]]=Fm;M[bi['ball_'+s]]=Fm; LEG[s]=(A,B)
    M=np.array(M); hv=np.c_[p,np.ones(len(p))]; out=np.einsum('vb,bij,vj->vi',W,M,hv)[:,:3]
    j={n:J(p,n) for n in ('pelvis','spine-2','spine-1','neck','head','r-shoulder','l-shoulder','r-upper-leg','l-upper-leg','r-knee','l-knee','r-ankle','l-ankle')}
    for s in 'lr':
        j[s+'-elbow']=(M[bi['lowerarm_'+s]]@np.append(J(p,s+'-elbow'),1))[:3]; j[s+'-hand']=(M[bi['hand_'+s]]@np.append(J(p,s+'-hand'),1))[:3]
    for s in 'lr': j[s+'-knee']=(LEG[s][0]@np.append(J(p,s+'-knee'),1))[:3]; j[s+'-ankle']=(LEG[s][1]@np.append(J(p,s+'-ankle'),1))[:3]
    return out,j
body_f=[k for k,gn in enumerate(FG) if gn=='body']; bv=np.unique([i for k in body_f for i in F[k]])
POS={};JN={}
for n,(p,h) in SPEC.items():
    q,j=pose(p,h); lo=q[bv,1].min(); hi=q[bv,1].max(); s=h/(hi-lo); zc=j['pelvis'][2]; off=np.array([0,-lo,-zc]); POS[n]=(q+off)*s; jj={k:(v+off)*s for k,v in j.items()}
    JN[n]=[jj['pelvis'],jj['spine-2'] if jj['spine-2'][1]>jj['pelvis'][1] else jj['spine-1'],None,jj['neck'],jj['head'],jj['r-shoulder'],jj['r-elbow'],jj['r-hand'],jj['l-shoulder'],jj['l-elbow'],jj['l-hand'],jj['r-upper-leg'],jj['r-knee'],jj['r-ankle'],jj['l-upper-leg'],jj['l-knee'],jj['l-ankle']]
    a=JN[n]; a[1]=a[0]+(a[3]-a[0])*.22; a[2]=a[0]+(a[3]-a[0])*.6
    if a[4][1]<a[3][1]+.03: a[4]=a[3]+np.array([0,.09,.01])
REF='man'; P0=POS[REF]
# triangles with split uv
mouth=np.array(Image.open(D+'textures/mpfb_inside-mouth.jpg').convert('L').resize((1024,1024)))/255.
def uvs(t): u=VT[t];return mouth[int((1-u[1])*1023)%1024,int(u[0]*1023)%1024]
key={};VI=[];TI=[];tri=[]
for k in body_f:
    ids=[]
    if np.mean([uvs(t) for t in FT[k]])>.5: continue
    for a,b in zip(F[k],FT[k]):
        if (a,b) not in key: key[(a,b)]=len(VI); VI.append(a); TI.append(b)
        ids.append(key[(a,b)])
    tri.append(ids[:3])
    if len(ids)==4: tri.append([ids[0],ids[2],ids[3]])
VI=np.array(VI);TI=np.array(TI);tri=np.array(tri)
def vnorm(p,t):
    n=np.zeros_like(p); fn=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]])
    for c in range(3): np.add.at(n,t[:,c],fn)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
gt=VI[tri]; NOR={n:vnorm(POS[n],gt) for n in POS}
# regions on original vertices using reference landmarks
j=dict(zip(BONES,JN[REF])); y=P0[:,1]; x=P0[:,0]; z=P0[:,2]
arm=W17[:,[5,6,7,8,9,10]].sum(1); leg=W17[:,[11,12,13,14,15,16]].sum(1); hd=W17[:,[4]].sum(1)
def along(a,b): d=j[b]-j[a]; return ((P0-j[a])@d)/(d@d)
ua=np.where(x>0,along('armL','foreL'),along('armR','foreR')); fa=np.where(x>0,along('foreL','handL'),along('foreR','handR'))
isarm=arm>.5; neckY=j['neck'][1]
chin=P0[VI][(W17[VI][:,4]>.9)][:,1].min(); top=y[bv].max()
collar=neckY+.012-np.clip(z-j['neck'][2],-.1,.12)*.42+np.abs(x)*.12
R={}
R['head']=(~isarm)&(y>collar-.075)&((np.abs(x)<.15))
R['arm']=isarm&(ua>.42)
R['hand']=isarm&(fa>.8)
R['shank']=(y<j['shinL'][1]+.16)&(y>.05)&(~isarm)
R['foot']=(y<j['footL'][1]+.055)&(~isarm)&(leg>.4)
waist=j['hips'][1]+.03; crotch=j['legL'][1]-.09
R['tee']=((~isarm)&(y<collar)&(y>j['hips'][1]-.045))|(isarm&(ua<.6))
R['long']=((~isarm)&(y<collar+.012)&(y>j['hips'][1]-.075))|(isarm&(fa<.97))
R['tuck']=((~isarm)&(y<collar+.012)&(y>j['hips'][1]-.005))|(isarm&(fa<.97))
R['trouser']=(~isarm)&(y<waist)&(y>.05)
R['short']=(~isarm)&(y<waist)&(y>j['shinL'][1]+.05)
hu=(y-chin)/(top-chin); hz=(z-(z[bv][hd[bv]>.9].mean()))/.1
hl=np.interp(hz,[-1.2,-.7,-.35,-.1,.12,.3,.62,.85,1.2],[.22,.24,.34,.5,.56,.72,.80,.845,.86])
R['scalp']=(hd>.6)&(hu>hl-.02)
def lap(n,t):
    e=np.r_[t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]; A=sp.coo_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(n,n)).tocsr(); A.data[:]=1; d=np.asarray(A.sum(1)).ravel(); return sp.diags(1/np.maximum(d,1))@A
def region(name):
    m=R[name][VI]; t=tri[m[tri].all(1)]; return t
OUT={}
cloth={'tee':(14,.014),'long':(16,.013),'tuck':(16,.010),'trouser':(18,.012),'short':(16,.014),'foot':(8,.007),'scalp':(3,.0)}
def border(t):
    e=np.sort(np.r_[t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]],1); u,c=np.unique(e,axis=0,return_counts=True); return np.unique(u[c==1])
for name in ['head','arm','hand','shank','foot','tee','long','tuck','trouser','short','scalp']:
    t=region(name)
    skin=name in('head','arm','hand','shank')
    if skin:
        used,inv=np.unique(t,return_inverse=True); t2=inv.reshape(-1,3); ov=VI[used]; pos={n:POS[n][ov] for n in POS}; nor={n:NOR[n][ov] for n in POS}; uv=VT[TI[used]].copy(); uv[:,1]=1-uv[:,1]
        w=W17[ov]
    else:
        gt2=VI[t]; used,inv=np.unique(gt2,return_inverse=True); t2=inv.reshape(-1,3); ov=used; it,off=cloth[name]; LP=lap(len(used),t2); B=border(t2); Bm=np.zeros(len(used),bool);Bm[B]=1
        # smooth the border along itself so hems are straight
        e=np.sort(np.r_[t2[:,[0,1]],t2[:,[1,2]],t2[:,[2,0]]],1); uu,cc=np.unique(e,axis=0,return_counts=True); be=uu[cc==1]; BA=sp.coo_matrix((np.ones(len(be)*2),(np.r_[be[:,0],be[:,1]],np.r_[be[:,1],be[:,0]])),(len(used),)*2).tocsr(); BL=sp.diags(1/np.maximum(np.asarray(BA.sum(1)).ravel(),1))@BA
        pos={};nor={}; yr=P0[ov,1]; 
        for n in POS:
            p=POS[n][ov].copy(); q=p.copy()
            for k in range(it):
                q=np.where(Bm[:,None],BL@q*.6+q*.4,(LP@q)*.6+q*.4)
            for k in range(26): q=np.where(Bm[:,None],(BL@q)*.5+q*.5,q)
            for k in range(3): q=np.where(Bm[:,None],q,(LP@q)*.5+q*.5)
            nn=vnorm(q,t2); o=np.full(len(q),off)
            # never sink below the real skin
            push=np.maximum(((p-q)*nn).sum(1),0); 
            for k in range(4): push=np.maximum(push,LP@push)
            for k in range(4): push=.5*push+.5*(LP@push)
            if name in('tee','long'):
                o=o+np.clip((JN[n][1][1]+.05-q[:,1])/.2,0,1)*.02*(W17[ov][:,[5,6,7,8,9,10]].sum(1)<.4)
                if name=='tee': o=o+np.clip((ua[ov]-.15)/.45,0,1)*.02*isarm[ov]
                else: o=o+np.clip((fa[ov])/.9,0,1)*.004*isarm[ov]
            if name in('trouser','short'): o=o-np.clip((q[:,1]-(JN[n][0][1]-.05))/.05,0,1)*.012
            if name=='trouser': o=o+np.clip((JN[n][12][1]+.1-q[:,1])/.45,0,1)*.012
            if name=='short': o=o+np.clip((JN[n][11][1]-q[:,1])/.3,0,1)*.02
            if name=='foot':
                sd=np.where(q[:,0]>0,1,-1)
            r=q+nn*(o+push)[:,None]
            if name=='foot':
                r[:,1]=np.maximum(r[:,1],.0); low=p[:,1]<.03; r[low,1]=np.minimum(r[low,1],.012+0*r[low,1]);
                for s in (-1,1):
                    m=(p[:,0]*s>0); c=r[m].mean(0); f=(r[m,2]-c[2]); r[m,2]=c[2]+f*1.03
            pos[n]=r; nor[n]=vnorm(r,t2)
        # soft fabric folds in shading only
        p=pos[REF]; ang=np.arctan2(p[:,0],p[:,2]); uv=np.c_[ang/6.2832*2.6+.5,p[:,1]*1.25]; ia=isarm[ov]
        if name in('tee','long','tuck'): cx=np.where(p[:,0]>0,j['armL'][0],j['armR'][0]); a2=np.arctan2(p[:,0]-cx,p[:,2]-j['armL'][2]); uv[ia]=np.c_[a2/6.2832*.8,p[:,1]*1.25][ia]
        if name in('trouser','short'): cx=np.where(p[:,0]>0,j['legL'][0],j['legR'][0]); a2=np.arctan2(p[:,0]-cx,p[:,2]); uv=np.c_[a2/6.2832*1.2,p[:,1]*1.25]
        w=W17[ov].copy()
        # shorten uv wraps
        d=uv[t2]; bad=(d[:,:,0].max(1)-d[:,:,0].min(1))>.5*(1 if name not in('trouser','short') else .5)
        extra={};pk=[]
        for f in np.where(bad)[0]:
            m=uv[t2[f],0].max(); per=2.6 if not(name in('trouser','short')) and not ia[t2[f]].any() else (.8 if name in('tee','long','tuck') else 1.2)
            for c in range(3):
                v=t2[f,c]
                if m-uv[v,0]>per/2:
                    if v not in extra: extra[v]=len(ov)+len(pk); pk.append((v,per))
                    t2[f,c]=extra[v]
        if pk:
            ii=np.array([a for a,_ in pk]); uv=np.r_[uv,uv[ii]+np.array([[b,0] for _,b in pk])]; w=np.r_[w,w[ii]]; ov=np.r_[ov,ov[ii]]
            for n in POS: pos[n]=np.r_[pos[n],pos[n][ii]]; nor[n]=np.r_[nor[n],nor[n][ii]]
    OUT[name]=dict(t=t2,pos=pos,nor=nor,uv=uv,w=w,ov=ov)
BUD={'x':{'head':7600,'arm':3600,'hand':2800,'shank':900,'foot':700,'tee':3600,'long':4200,'tuck':3800,'trouser':3600,'short':2400,'scalp':1200},'hi':{'head':3600,'arm':2200,'hand':1700,'shank':500,'foot':700,'tee':1300,'long':1700,'tuck':1500,'trouser':1300,'short':900,'scalp':700},'lo':{'head':1000,'arm':640,'hand':460,'shank':160,'foot':200,'tee':420,'long':560,'tuck':480,'trouser':420,'short':300,'scalp':200}}
jobs=[];ks=[]
for L in BUD:
    for n,o in OUT.items():
        p=o['pos'][REF]; sc=np.ones(len(p)); q=p.copy()
        if n=='head': # spend triangles on the face
            face=(hu[o['ov']]>0)&(hu[o['ov']]<.8)&(P0[o['ov'],2]>P0[bv][:,2].mean()+.04); 
        a=np.c_[o['nor'][REF],o['uv']]; wt=[.35,.35,.35,.6 if n in('head','arm','hand') else .05,.6 if n in('head','arm','hand') else .05]
        jobs.append(dict(p=q.ravel().tolist(),a=a.ravel().tolist(),an=5,w=wt,i=o['t'].ravel().tolist(),t=BUD[L][n],lock=int(L!='lo' and n in cloth and n!='scalp')));ks.append((L,n))
json.dump(jobs,open('jobs.json','w')); subprocess.check_call(['node','dec.mjs','jobs.json','res.json']); res=json.load(open('res.json'))
blob=bytearray();meta={'bones':BONES,'bodies':{n:{'j':np.round(np.array(JN[n]),4).tolist(),'h':SPEC[n][1]} for n in POS},'pieces':{}}
def put(a):
    while len(blob)%4: blob.append(0)
    o=len(blob); blob.extend(a.tobytes()); return o
for (L,n),r in zip(ks,res):
    o=OUT[n]; r=np.array(r); used,inv=np.unique(r,return_inverse=True); w=o['w'][used]; ix=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,ix,1); ww/=ww.sum(1,keepdims=True); wb=np.round(ww*255).astype(np.uint8)
    m={'n':len(used),'k':len(inv),'i':put(inv.astype(np.uint16)),'u':put(o['uv'][used].astype(np.float32)),'b':put(ix.astype(np.uint8)),'w':put(wb),'p':{},'q':{}}
    for b in POS: m['p'][b]=put(np.round(o['pos'][b][used]*8000).astype(np.int16)); m['q'][b]=put(np.round(o['nor'][b][used]*127).astype(np.int8))
    meta['pieces'][L+'/'+n]=m; print(L,n,len(inv)//3,len(used))
for nm in ('tee','long'):
    o=OUT[nm]; B=border(o['t']); 
    for n in POS:
        q=o['pos'][n][B]; nk=JN[n][3]; m=(q[:,1]>nk[1]-.09)&(np.abs(q[:,0])<.12); q=q[m]; an=np.arctan2(q[:,0],q[:,2]-nk[2]); pts=[]
        for k in range(28):
            a=k/28*2*np.pi-np.pi; dd=np.abs((an-a+np.pi)%(2*np.pi)-np.pi); w_=np.exp(-(dd/.22)**2); pts.append((q*w_[:,None]).sum(0)/w_.sum())
        pts=np.array(pts)
        for _ in range(3): pts=.25*np.roll(pts,1,0)+.5*pts+.25*np.roll(pts,-1,0)
        meta['bodies'][n]['c_'+nm]=np.round(np.array(pts),4).tolist()
# head frame for hats and hair, and eyes
for n in POS:
    p=POS[n]; H=bv[W17[bv][:,4]>.9]; hp=p[H]; side=hp[(hp[:,1]>hp[:,1].max()-.1)]; e=[]
    for s in 'rl': q=p[list(grp['helper-'+s+'-eye'])]; e.append([*np.round(q.mean(0),4).tolist(),round(float((q[:,0].max()-q[:,0].min())/2),4)])
    # torso silhouette by height for skirts and wrappers
    prof=[]
    tb=bv[(arm[bv]<.3)]
    for yy in np.arange(.1,1.5,.05):
        q=p[tb]; q=q[np.abs(q[:,1]-yy)<.03]; prof.append([round(yy,3),round(float(np.abs(q[:,0]).max()),4),round(float(q[:,2].max()),4),round(float(q[:,2].min()),4)])
    meta['bodies'][n].update(top=round(float(hp[:,1].max()),4),chin=round(float(p[VI][(W17[VI][:,4]>.9)][:,1].min()),4),hw=round(float(np.abs(side[:,0]).max()),4),hf=round(float(side[:,2].max()),4),hb=round(float(side[:,2].min()),4),eyes=e,prof=prof)
hdr=json.dumps(meta,separators=(',',':')).encode()
while len(hdr)%4: hdr+=b' '
open('people.bin','wb').write(np.uint32(len(hdr)).tobytes()+hdr+bytes(blob)); print('bytes',len(blob)+len(hdr),{n:meta['bodies'][n]['top'] for n in POS})
# ---------- skin textures painted from 3D position
S=2048
def bake(ref,brow,beard,hair,lip,seed):
    rng=np.random.default_rng(seed); p=POS[ref][VI]; nn=NOR[ref][VI]; u=VT[TI]*S; u[:,1]=S-u[:,1]; pos=np.zeros((S,S,3));nrm=np.zeros((S,S,3));cov=np.zeros((S,S),bool);cav=np.zeros((S,S)); 
    LP=lap(len(V),VI[tri]); c=((LP@POS[ref]-POS[ref])*NOR[ref]).sum(1); c=(LP@(LP@c))[VI]; hw=W17[VI][:,4]; hand=W17[VI][:,[7,10]].sum(1); base=V[VI]; 
    hdm=np.zeros((S,S));ham=np.zeros((S,S)); bn=vnorm(V,VI[tri])[VI][:,1]; palm=np.zeros((S,S))
    for t in tri:
        a=u[t]; x0,y0=np.maximum(np.floor(a.min(0)-1).astype(int),0); x1,y1=np.minimum(np.ceil(a.max(0)+1).astype(int),S-1)
        if x1<=x0 or y1<=y0: continue
        X,Y=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5); d=(a[1,1]-a[2,1])*(a[0,0]-a[2,0])+(a[2,0]-a[1,0])*(a[0,1]-a[2,1])
        if abs(d)<1e-9: continue
        w0=((a[1,1]-a[2,1])*(X-a[2,0])+(a[2,0]-a[1,0])*(Y-a[2,1]))/d; w1=((a[2,1]-a[0,1])*(X-a[2,0])+(a[0,0]-a[2,0])*(Y-a[2,1]))/d; w2=1-w0-w1; m=(w0>-.25)&(w1>-.25)&(w2>-.25)&~(cov[y0:y1+1,x0:x1+1]&((w0<0)|(w1<0)|(w2<0)))
        B=np.stack([w0,w1,w2],-1)[m]; yy,xx=np.where(m); yy+=y0;xx+=x0; pos[yy,xx]=B@p[t]; nrm[yy,xx]=B@nn[t]; cav[yy,xx]=B@c[t]; hdm[yy,xx]=B@hw[t]; ham[yy,xx]=B@hand[t]; palm[yy,xx]=B@bn[t]; cov[yy,xx]=True
    x_,y_,z_=pos[...,0],pos[...,1],pos[...,2]; b=meta['bodies'][ref]; ch,tp=b['chin'],b['top']; U=(y_-ch)/(tp-ch); zm=np.mean([POS[ref][i,2] for i in bv if W17[i,4]>.9]); Z=(z_-zm)/.1; hm=np.clip((hdm-.35)/.3,0,1)
    noise=lambda s: np.array(Image.fromarray((rng.random((S//s,S//s))*255).astype(np.uint8)).resize((S,S),Image.BICUBIC))/255.
    n1,n2,n3=noise(3),noise(10),noise(80); col=np.ones((S,S,3))*(.93+.07*n3[...,None]); col*= (1-np.clip(cav*70,0,.45))[...,None]; col*=(.985+.03*(n1-.5))[...,None]
    n4=noise(24)[...,None]; col*=np.array([1,1,1])+(n4-.5)*np.array([.10,.07,.05]); col*=(.93+.14*noise(200))[...,None]
    el=np.exp(-((y_-JN[ref][6][1])/.035)**2)*(np.abs(x_)>.2)+np.exp(-((y_-JN[ref][12][1])/.05)**2)*(np.abs(x_)<.25)*(hdm<.1); col*=(1-.16*np.clip(el,0,1)*(.6+.8*n1))[...,None]
    pm=np.clip(ham*1.2-.1,0,1)*np.clip(-palm*1.6-.1,0,1); col=col*(1-pm[...,None])+pm[...,None]*np.array([1.75,1.5,1.4])*col
    M=lambda f: np.array(Image.open(D+f'textures/mpfb_{f_}.jpg').convert('L').resize((S,S)))/255.
    def M(n): return np.array(Image.open(D+f'textures/mpfb_{n}.jpg').convert('L').resize((S,S),Image.BICUBIC).filter(ImageFilter.GaussianBlur(S/680)))/255.
    nail=M('fingernails'); col=col*(1-.5*nail[...,None])+.5*nail[...,None]*np.array([1.7,1.45,1.4]); lp=M('lips'); col=col*(1-lp[...,None])+lp[...,None]*col*np.array(lip)
    ex,ey=abs(b['eyes'][1][0]),b['eyes'][1][1]; ax=np.abs(x_); front=(Z>.25)&(hdm>.6)
    sock=np.exp(-(((ax-ex)/.02)**2+((y_-ey)/.012)**2))*front; col*=(1-.24*sock)[...,None]; ck=np.exp(-(((ax-.043)/.02)**2+((y_-(ey-.034))/.017)**2))*front; ns=np.exp(-((ax/.013)**2+((y_-(ey-.03))/.02)**2))*front; fh=np.exp(-((ax/.05)**2+((y_-(ey+.055))/.022)**2))*front; col*=(1+np.clip(.13*ck+.12*ns+.08*fh,0,.2))[...,None]*np.array([1.02,1.,.985])
    # upper lash line
    tt=(ax-(ex-.018))/.052; by=ey+.0185+.0075*np.sin(np.clip(tt,0,1)*2.3)-.004*np.clip(tt-.7,0,1); th=(.0052 if brow=='m' else .0032)*(1-.65*np.clip(tt,0,1)); bm=np.clip(1.25-np.abs(y_-by)/th,0,1)*(tt>0)*(tt<1)*front*(.6+.5*n1); bm=np.clip(bm,0,1)*.9
    hair_l=np.interp(Z,[-1.2,-.7,-.35,-.1,.12,.3,.62,.85,1.2],[.2,.22,.32,.46,.54,.80,.885,.915,.92]) ; hmk=np.clip((U-hair_l)*38+.5,0,1)*hm*(.86+.14*n1) if hair else 0*U
    if hair: sb=(Z>.02)&(Z<.2)&(U>.42)&(U<.75)&(ax>.055); hmk=np.maximum(hmk,sb*hm*.85)
    br=0*U
    if beard:
        line=np.interp(Z,[-.05,.05,.25,.5,.75,1.0],[.42,.44,.29,.185,.16,.165]); low=np.interp(Z,[0,.4,1],[.1,-.06,-.1]); br=np.clip((line-U)*30+.4,0,1)*np.clip((U-low)*22+.5,0,1)*np.clip((Z+.02)*14,0,1); ly=y_[lp>.6].mean() if (lp>.6).any() else ch+.05; must=np.exp(-((y_-(ly+.0165))/.0055)**2*1.3)*(ax<.031)*(Z>.6); br=np.maximum(br,must*1.0)*(1-np.clip(lp*1.6,0,1))*hm*(.62+.45*n1)*beard
    dark=np.array([.13,.11,.10])*1.0; 
    for m_ in (hmk,np.clip(br,0,1)*.93,bm): col=col*(1-m_[...,None])+dark*m_[...,None]
    a=np.clip(col/1.75,0,1); a[~cov]=.55; im=Image.fromarray((np.power(a,1/2.2)*255).astype(np.uint8)); FX.update(front=front,hd=hdm,ham=ham,lp=lp,nail=nail,cov=cov,ck=ck,ns=ns,fh=fh,cav=cav); return im
FX={}
os.makedirs('tex',exist_ok=True)
bake('fit','m',1,True,[1.06,.8,.78],1).save('tex/skin_m1.jpg',quality=86); bake('man','m',0,True,[1.05,.78,.76],2).save('tex/skin_m2.jpg',quality=86); bake('lady','f',0,True,[1.25,.62,.64],3).save('tex/skin_f.jpg',quality=86)

# shared pores, creases and oiliness (R,G normal, B roughness)
from scipy import ndimage as nd
r=np.random.default_rng(5); N_=2048; g=lambda s: (lambda a:(a-a.mean())/a.std())(nd.gaussian_filter(r.normal(size=(N_,N_)),s,mode='wrap'))
f=nd.gaussian_filter(FX['front'].astype(float),20); pores=np.clip(g(1.5)-.9,0,3); fine=g(1.2); cross=np.abs(g((1.2,5)))+np.abs(g((5,1.2))); hgt=-pores*(.5+.9*f)+fine*.18-cross*.28*(1-f*.6)+g(9)*.5; lips=nd.gaussian_filter(FX['lp'],2); hgt=hgt*(1-lips)+lips*(g((9,1.6))*.9); hgt*=(1-FX['nail'])
dx=(np.roll(hgt,-1,1)-np.roll(hgt,1,1))*.22; dy=(np.roll(hgt,-1,0)-np.roll(hgt,1,0))*.22; l=1/np.sqrt(dx*dx+dy*dy+1); oil=nd.gaussian_filter(np.clip(FX['ck']+FX['ns']+FX['fh'],0,1),12); ro=np.clip(.62-.2*oil-.22*lips-.3*FX['nail']+.05*g(14)+.05*pores,.2,.95)
Image.fromarray((np.clip(np.stack([-dx*l*.5+.5,-dy*l*.5+.5,ro],-1),0,1)*255).astype(np.uint8)).save('tex/skin_n.webp',quality=84,method=6)
