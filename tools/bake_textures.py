"""Bakes every surface in public/tx: colour (_c) and packed normal XY + roughness (_n). All made here, except the
grass ground, which is Ground037 by ambientCG (CC0). Usage: python tools/bake_textures.py <folder with ground037_*.png>"""
import numpy as np, sys
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
from scipy.spatial import cKDTree
OUT=__file__.rsplit('/tools',1)[0]+'/public/tx/'; rg=np.random.default_rng(7); N=1024
def noise(n,beta,lo=1,hi=1e9,seed=0,ax=(1,1)):
    r=np.random.default_rng(seed); f=np.hypot(np.fft.fftfreq(n)[:,None]*n*ax[1],np.fft.fftfreq(n)[None]*n*ax[0]); f[0,0]=1; a=f**(-beta)*(f>=lo)*(f<=hi); a[0,0]=0
    x=np.fft.ifft2(np.fft.fft2(r.normal(size=(n,n)))*a).real; return (x-x.mean())/x.std()
S=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); mix=lambda a,b,t:a+(b-a)*(t[...,None] if np.ndim(a)>np.ndim(t) or np.ndim(b)>np.ndim(t) else t)
hexc=lambda h:np.array([int(h[i:i+2],16) for i in (1,3,5)])/255.
def cells(n,k,seed,jit=1.):
    r=np.random.default_rng(seed); p=r.random((k,2))*n; q=np.concatenate([p+[a*n,b*n] for a in(-1,0,1) for b in(-1,0,1)]); y,x=np.mgrid[0:n,0:n]; d,i=cKDTree(q).query(np.c_[x.ravel(),y.ravel()],k=2); return d[:,0].reshape(n,n),d[:,1].reshape(n,n),(i[:,0]%k).reshape(n,n)
def normal(h,s):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*s; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*s; l=1/np.sqrt(dx*dx+dy*dy+1); return -dx*l,dy*l
def save(name,c,h,rough,s=1.,q=86):
    c=np.clip(c,0,1); Image.fromarray((c*255).astype('uint8')).save(OUT+name+'_c.webp',quality=q,method=6); nx,ny=normal(h,s); p=np.stack([nx*.5+.5,ny*.5+.5,np.clip(rough*np.ones_like(h),0,1)],-1); Image.fromarray((p*255).astype('uint8')).save(OUT+name+'_n.webp',quality=72,method=6); print(name,c.shape)
# ---- asphalt: stones in tar, oil, patches, cracks
d1,d2,i=cells(N,16000,1); stone=np.clip((d2-d1)/3.2,0,1); tone=np.random.default_rng(2).random(16000)[i]; big=noise(N,1.6,1,9,3); mid=noise(N,1.1,6,90,4); fine=noise(N,.2,120,500,5)
t=.235+.13*stone*(.35+tone)+.018*mid+.03*big*.6+.012*fine; c=np.stack([t*1.03,t*1.0,t*.955],-1); pale=S(noise(N,2.,1,7,8),.5,1.6); c=mix(c,c*1.32+np.array([.045,.035,.02]),pale*.7)
w1=noise(N,1.5,2,60,9)*16; w2=noise(N,1.5,2,60,10)*16; a1,a2,_=cells(N,26,11); y,x=np.mgrid[0:N,0:N]; e=(a2-a1); e=nd.map_coordinates(e,[(y+w1)%N,(x+w2)%N],order=1,mode='wrap'); crack=(1-S(e,.6,2.6))*S(noise(N,1.8,1,8,12),.1,.7); oil=S(noise(N,1.7,2,22,13),1.5,2.6)
c=c*(1-.72*crack[...,None])*(1-.45*oil[...,None]); save('road',c,stone*.8*(.6+tone*.6)-crack*2.4+mid*.12,.9-.12*stone*tone-.3*oil,1.5)
# ---- painted plaster: rolled paint over trowelled render, hairlines, faint stains (tinted per building)
f=noise(N,.7,40,420,20); lo=noise(N,1.7,1,10,21); mid=noise(N,1.3,6,60,22); spall=S(noise(N,1.5,3,40,23),2.7,2.95); a1,a2,_=cells(N,14,24); e=nd.map_coordinates(a2-a1,[(y+w1*1.2)%N,(x+w2*1.2)%N],order=1,mode='wrap'); hair=(1-S(e,.3,1.3))*S(noise(N,1.8,1,6,25),.5,1.2)
t=.9+.022*lo+.016*mid+.01*f; c=np.stack([t,t*.99,t*.965],-1); c=mix(c,hexc('#8f8272')*np.ones_like(c),spall*.8); c=c*(1-.38*hair[...,None]); save('plaster',c,f*.35+mid*.3-spall*2.6-hair*1.6,.86+.05*mid,1.1)
# ---- concrete
pore=S(noise(N,.5,60,300,30),2.2,2.9); lo=noise(N,1.6,1,12,31); mid=noise(N,1.2,5,80,32); st=S(noise(N,1.5,1,30,33,(.5,3.2)),.8,2.2); t=.62+.045*lo+.03*mid; c=np.stack([t,t*.985,t*.945],-1); c=mix(c,c*np.array([.66,.62,.55]),st*.7)*(1-.45*pore[...,None]); save('conc',c,mid*.35-pore*2.4+noise(N,.6,60,400,34)*.25,.9-.05*lo,1.2)
# ---- sandy soil of the Delta: grains, pebbles, trodden and wheel-packed parts
g=noise(N,.35,90,500,40); lo=noise(N,1.7,1,9,41); mid=noise(N,1.3,5,60,42); p1,p2,pi=cells(N,5200,43); ps=np.random.default_rng(44).random(5200); peb=(p1<1.2+ps[pi]**6*8)*(ps[pi]>.55); ph=np.sqrt(np.clip(1-(p1/(1.2+ps[pi]**6*8+.01))**2,0,1))*peb
c=mix(np.ones((N,N,3))*hexc('#a58b67'),np.ones((N,N,3))*hexc('#c4ab84'),S(lo+mid*.5,-1.4,1.5)); c=c*(1+.05*g[...,None]+.05*mid[...,None]); c=mix(c,(hexc('#8d8172')*(.6+.75*ps[pi])[...,None]),peb*.9); leaf=S(noise(N,1.,14,90,45),2.6,2.9); c=mix(c,np.ones_like(c)*hexc('#6b5a38'),leaf*.7); save('sand',c,g*.4+mid*1.1+ph*3.4+lo*.6,.95,1.1)
# ---- red laterite
c=mix(np.ones((N,N,3))*hexc('#7d4b2c'),np.ones((N,N,3))*hexc('#a86a41'),S(noise(N,1.6,1,30,50),-1.4,1.4)); c=c*(1+.06*noise(N,.4,80,500,51)[...,None]); c=mix(c,hexc('#5c4636')*(.6+.8*ps[pi])[...,None],peb*.8); save('dirt',c,noise(N,.9,8,300,52)*.9+ph*3,.96,1.2)
# ---- corrugated roofing sheet, 12 waves, overlaps, nails, rust (light base, tinted per roof)
u=x/N; v=y/N; wv=np.sin(u*2*np.pi*16); lap=(np.mod(v*2,1)<.012)*1.; sheet=np.floor(v*2)*7+np.floor(u*4); sh=np.random.default_rng(60).random(64)[sheet.astype(int)%64]; rust=S(noise(N,1.5,1,60,61,(.5,1.5))+.5*sh+S(np.mod(v*2,1),.72,1.)*.9,.95,2.3); nail=((np.mod(u*8+.0,1)-.5)**2*(N/8)**2+(np.mod(v*4,1)-.08)**2*(N/4)**2)<9
t=.72+.05*wv+.05*sh+.03*noise(N,1.2,3,60,62); c=np.stack([t*.98,t,t*1.01],-1); rc=mix(np.ones((N,N,3))*hexc('#8a4c26'),np.ones((N,N,3))*hexc('#5c2f1a'),S(noise(N,1.1,6,120,63),-1,1.4)); c=mix(c,rc*1.15,rust*.92); c=c*(1-.5*lap[...,None])*(1-.55*nail[...,None])*(1-.16*S(-wv,.4,1.)[...,None]); save('tin',c,wv*10.5+lap*5+nail*4+rust*noise(N,.6,40,400,64)*.6,.46+.42*rust,.55)
# ---- interlocking paving
bw,bh=N//8,N//16; row=y//bh; X=(x+(row%2)*bw//2)%N; bx=X%bw; by=y%bh; ed=np.minimum(np.minimum(bx,bw-1-bx),np.minimum(by,bh-1-by)); id_=(X//bw)*31+row*17; tn=np.random.default_rng(70).random(4096)[id_%4096]; j=S(ed,1.5,6); m=noise(N,1.2,5,120,71)
c=mix(np.ones((N,N,3))*hexc('#7d6f62'),np.ones((N,N,3))*hexc('#a59683'),tn)*(1+.05*m[...,None]); c=mix(np.ones_like(c)*hexc('#4b4338'),c,j); moss=S(noise(N,1.6,2,30,72),1.,2.)*(1-j); c=mix(c,np.ones_like(c)*hexc('#4f5a2c'),moss*.8); save('pave',c,j*6+m*.5+noise(N,.5,80,400,73)*.4,.88,1.1)
# ---- floors for inside: glazed tiles and wood boards
k=N//4; ed=np.minimum(np.minimum(x%k,k-1-x%k),np.minimum(y%k,k-1-y%k)); j=S(ed,1.5,4.5); vein=np.abs(noise(N,1.5,2,90,80)); vt=np.random.default_rng(81).random(16)[(x//k)+(y//k)*4]; t=.8+.03*vt-.08*(1-S(vein,0,.22))*S(noise(N,1.6,1,9,82),.0,1.2)+.012*noise(N,1.3,3,40,83); c=np.stack([t,t*.975,t*.93],-1); c=mix(np.ones_like(c)*.42,c,j); save('tile',c,j*3,.13+.6*(1-j)+.05*np.clip(noise(N,1.4,2,40,84),0,3),.8)
ph_=N//8; row=y//ph_; off=(row*397)%N; X=(x+off)%N; ed=np.minimum(np.minimum(y%ph_,ph_-1-y%ph_),np.minimum(X%N,N-1-X%N)*1.); j=S(ed,.5,3.5); tn=np.random.default_rng(90).random(8)[row]; gr=noise(N,1.1,2,400,91,(1.,.045)); gr2=noise(N,1.4,2,60,92,(1.,.08)); c=mix(np.ones((N,N,3))*hexc('#6b4124'),np.ones((N,N,3))*hexc('#b47c48'),S(gr*.6+gr2*.5+tn*1.6-.8,-1.7,1.9)); c=mix(np.ones_like(c)*hexc('#24150b'),c,j); save('wood',c,j*3.4+gr*.35,.42+.1*np.clip(gr,-1,1)+.4*(1-j),.8)
# ---- woven cloth, neutral (people's clothes)
n=512; yy,xx=np.mgrid[0:n,0:n]; a=np.sin(xx*2*np.pi/8+np.where((yy//4)%2,np.pi,0)); w=a*np.abs(np.sin(yy*np.pi/4)); fold=noise(n,1.9,1,9,95); t=.93+.03*w+.03*noise(n,1.,10,200,96); save('cloth',np.stack([t]*3,-1),w*1.2+fold*9,.9,.6)
# ---- leafy ground from ambientCG Ground037 (CC0)
if len(sys.argv)>1:
    a=np.asarray(Image.open(sys.argv[1]+'/ground037_alb_ht.png').convert('RGBA'))/255.; b=np.asarray(Image.open(sys.argv[1]+'/ground037_nrm_rgh.png').convert('RGBA'))/255.; c=a[...,:3]*np.array([.86,.97,.72]); Image.fromarray((np.clip(c,0,1)*255).astype('uint8')).save(OUT+'grass_c.webp',quality=86,method=6); p=np.stack([b[...,0],b[...,1],np.clip(b[...,3]*.3+.68,0,1)],-1); Image.fromarray((p*255).astype('uint8')).save(OUT+'grass_n.webp',quality=72,method=6)

# ---- facades: 12 m x 12.8 m, four windows by four floors. _c colour, _n normal+rough, _m glass / paint / metal
M=2048; C=M//4; up=lambda n:np.asarray(Image.open(OUT+n+'_c.webp').convert('RGB'))/255.
class Lay:
    def __init__(s): s.h=Image.new('F',(M,M),0.); s.col=Image.new('RGB',(M,M),(0,0,0)); s.a=Image.new('L',(M,M),0); s.g=Image.new('L',(M,M),0); s.p=Image.new('L',(M,M),255); s.r=Image.new('L',(M,M),0); s.mt=Image.new('L',(M,M),0)
    def box(s,x0,y0,x1,y1,h,col=None,rough=None,glass=0,paint=0,metal=0):
        b=[int(x0),int(y0),int(x1)-1,int(y1)-1]; ImageDraw.Draw(s.h).rectangle(b,fill=float(h)); 
        if col: ImageDraw.Draw(s.col).rectangle(b,fill=tuple(int(col[i:i+2],16) for i in (1,3,5))); ImageDraw.Draw(s.a).rectangle(b,fill=255); ImageDraw.Draw(s.p).rectangle(b,fill=255 if paint else 0)
        if rough: ImageDraw.Draw(s.r).rectangle(b,fill=int(rough*255))
        ImageDraw.Draw(s.g).rectangle(b,fill=255*glass); ImageDraw.Draw(s.mt).rectangle(b,fill=255*metal)
def facade(k):
    L=Lay(); r=np.random.default_rng(200+k); base=np.tile(up('plaster' if k<2 else 'conc'),(2,2,1)); drip=np.zeros((M,M))
    for fy in range(4):
        for fx in range(4):
            X,Y=fx*C,fy*C; b=lambda x0,y0,x1,y1,h,*a,**q:L.box(X+x0,Y+y0,X+x1,Y+y1,h,*a,**q)
            if k==0: # louvre window behind burglary proof, concrete sill and hood
                x0,y0,x1,y1=128,116,384,366; b(x0-34,y0-46,x1+34,y0-24,26,'#d9d5cb',.9,paint=1); b(x0-14,y0-14,x1+14,y1+14,5,'#eceae2',.7); b(x0,y0,x1,y1,-26,'#2a2c2c',.4); n=9; H=(y1-y0)/n
                for m in range(2):
                    a0=x0+6+m*(x1-x0)/2; a1=a0+(x1-x0)/2-12
                    for q in range(n): b(a0,y0+q*H+2,a1,y0+(q+1)*H-1,-18+(q%2)*2,'#20282b',.08,glass=1); b(a0,y0+(q+1)*H-3,a1,y0+(q+1)*H,-10,'#8c9698',.3)
                b((x0+x1)/2-5,y0,(x0+x1)/2+5,y1,-8,'#cfcabd',.5)
                for q in range(1,8): b(x0+q*(x1-x0)/8-2,y0,x0+q*(x1-x0)/8+3,y1,4,'#e4e1d8',.5,metal=0)
                for q in (.03,.36,.66,.96): b(x0,y0+q*(y1-y0),x1,y0+q*(y1-y0)+5,5,'#e4e1d8',.5)
                b(x0-34,y1+12,x1+34,y1+30,22,'#cfcac0',.9,paint=1); drip[Y+y1+30:Y+C,X+x0-20:X+x1+20]+=1
            elif k==1: # sliding window, slab edge, balcony rail
                x0,y0,x1,y1=62,84,450,404; b(x0-12,y0-12,x1+12,y1+12,-6,'#f1efe9',.35); b(x0,y0,x1,y1,-34,'#1c2427',.05,glass=1); mid=(x0+x1)/2; b(mid-8,y0,mid+8,y1,-20,'#e9ebe9',.35,metal=0); b(x0,y0,x0+9,y1,-20,'#e9ebe9',.35); b(x1-9,y0,x1,y1,-20,'#e9ebe9',.35); b(x0,y0,x1,y0+9,-20,'#e9ebe9',.35)
                b(0,448,C,C,30,'#d3cec3',.9,paint=1); b(0,448,C,454,34,'#e3dfd6',.9,paint=1); drip[Y+C-10:Y+C,X:X+C]+=1
                for q in range(0,C,24): b(q,364,q+6,448,40,'#23272a',.45)
                b(0,356,C,367,46,'#23272a',.4)
            elif k==2: # long ribbon windows between fins
                b(0,132,C,448,-30,'#1b2224',.05,glass=1); b(0,120,C,133,8,'#c9c6bd',.8); b(0,447,C,462,14,'#c2beb4',.85); b(0,0,48,C,30,'#c4c0b6',.88,paint=1); drip[Y+462:Y+C,X+48:X+C]+=1
                for q in (164,280,396): b(q-5,132,q+5,448,-14,'#8d9294',.35)
                b(48,238,C,247,-14,'#8d9294',.35)
            else:
                b(0,0,C,C-88,0,'#1a2226',.04,glass=1); b(0,C-88,C,C,-6,'#2c3a42',.18)
                for q in (0,C//2): b(q,0,q+14,C,16,'#9ba3a7',.28,metal=1)
                b(0,0,C,12,14,'#9ba3a7',.28,metal=1); b(0,C-94,C,C-84,14,'#9ba3a7',.28,metal=1)
    h=nd.gaussian_filter(np.asarray(L.h),1.1,mode="wrap"); a=np.asarray(L.a)/255.; col=np.asarray(L.col)/255.; paint=np.asarray(L.p)/255.; grain=base/base.mean((0,1)); c=np.where(a[...,None]>.5,col*np.where(paint[...,None]>.5,grain,1.+.0*grain),base)
    ao=np.clip((nd.gaussian_filter(h,15,mode='wrap')-h)/34.,0,1); ed=np.clip((nd.gaussian_filter(h,5,mode='wrap')-h)/16.,0,1); c=c*(1-.55*ao[...,None])*(1-.28*ed[...,None])
    dr=np.zeros((M,M)); 
    for q in range(0,150,2): dr=np.maximum(dr,np.roll(drip,q,0)*(1-q/150))
    st=noise(M,1.0,2,300,210+k,(.16,4)); dr=np.clip(dr,0,1)*S(st,-.1,1.8)*(np.asarray(L.g)<128); c=c*(1-dr[...,None]*np.array([.42,.48,.58]))
    rough=np.where(np.asarray(L.r)>0,np.asarray(L.r)/255.,.88); hn=h*.9+np.where(a>.5,0,np.tile(noise(1024,.8,30,400,220),(2,2))*.35); Image.fromarray((np.clip(c,0,1)*255).astype('uint8')).save(OUT+f'f{k}_c.webp',quality=84,method=6); nx,ny=normal(hn,.16); Image.fromarray((np.stack([nx*.5+.5,ny*.5+.5,rough],-1)*255).astype('uint8')).save(OUT+f'f{k}_n.webp',quality=80,method=6); Image.fromarray(np.stack([np.asarray(L.g),np.asarray(L.p),np.asarray(L.mt)],-1).astype('uint8')).resize((1024,1024),Image.BILINEAR).save(OUT+f'f{k}_m.webp',quality=80,method=6); print('facade',k)
for k in range(4): facade(k)
# ---- shop fronts: eight bays of 3.6 m, real depth in the shelves, light from the ceiling
W,Hh,B=4096,512,512; im=np.zeros((Hh,W,3)); ht=np.zeros((Hh,W)); ro=np.full((Hh,W),.85); em=np.zeros((Hh,W,3)); fr=np.random.default_rng(300); wall=np.tile(up('plaster')[:512],(1,4,1))*np.array([.86,.82,.74]); im[:]=wall
def rect(x0,y0,x1,y1,c,h=None,r=None,noise_=.03):
    x0,x1=int(x0),int(x1); y0,y1=int(y0),int(y1); 
    if x1<=x0 or y1<=y0: return
    im[y0:y1,x0:x1]=np.array(c)*(1+noise_*fr.normal(size=(y1-y0,x1-x0,1))); 
    if h is not None: ht[y0:y1,x0:x1]=h
    if r is not None: ro[y0:y1,x0:x1]=r
PC=[hexc(q) for q in ('#b8322a','#d9b23a','#2b5f9e','#e6e2d6','#3d7a4a','#c96a26','#7a2f58','#23262b','#8fb3c4','#5a3a26')]
def item(x0,y0,x1,y1):
    c=PC[fr.integers(10)]*(.55+.3*fr.random()); w=x1-x0; hh=y1-y0; s=np.clip(1.08-.55*np.abs(np.linspace(-1,1,int(w)))**2.2,0,2) if fr.random()>.45 else np.linspace(1.08,.8,int(w)); 
    if int(w)<3 or int(hh)<4: return
    p=np.ones((int(hh),int(w),3))*c; l0,l1=int(hh*.3),int(hh*.68); p[l0:l1]=PC[fr.integers(10)]*.95; p[(l0+l1)//2-1:(l0+l1)//2+1]=.12; im[int(y0):int(y0)+int(hh),int(x0):int(x0)+int(w)]=p*s[None,:,None]; ht[int(y0):int(y0)+int(hh),int(x0):int(x0)+int(w)]+=2
def room(X,a=26,b=B-26,t=52): 
    yy=np.linspace(0,1,Hh-t)[:,None]; xx=np.abs(np.linspace(-1,1,b-a))[None]; g=(.36-.2*yy)*(1-.5*xx**2); im[t:,X+a:X+b]=g[...,None]*np.array([1.,.86,.66]); ht[t:,X+a:X+b]=-30; ro[t:,X+a:X+b]=.8
def frame(X,c='#d8d2c4',a=26,b=B-26,t=52): 
    for q in ((a-12,t-12,b+12,t),(a-12,t-12,a,Hh),(b,t-12,b+12,Hh)): rect(X+q[0],q[1],X+q[2],q[3],hexc(c),6,.7)
def shutter(X,c):
    for y0 in range(52,Hh,10): t=(np.sin(np.linspace(0,np.pi,10))*.4+.62)[:,None,None]; h_=min(10,Hh-y0); im[y0:y0+h_,X+26:X+B-26]=(hexc(c)*t)[:h_]; ht[y0:y0+h_,X+26:X+B-26]=(-8+np.sin(np.linspace(0,np.pi,10))*7)[:h_,None]
    ro[52:,X+26:X+B-26]=.5; rs=S(noise(1024,1.2,2,80,301)[:Hh-52,:B-52],1.,2.4)[...,None]; im[52:,X+26:X+B-26]=im[52:,X+26:X+B-26]*(1-rs*.7)+hexc('#6a3a1f')*rs*.7; rect(X+B/2-26,Hh-46,X+B/2+26,Hh-36,hexc('#22252a'),2,.4)
for i in range(8):
    X=i*B
    if i in (2,6): shutter(X,'#3f5f7c' if i==2 else '#7f8a86'); frame(X); continue
    room(X)
    if i in (0,): # clothes on rails
        for row,y0 in enumerate((92,262)):
            rect(X+40,y0-8,X+B-40,y0-4,hexc('#8d9294'),-18,.3)
            for q in range(17):
                x0=X+42+q*25; c=PC[fr.integers(10)]*(.65+.4*fr.random()); hh=int(96+fr.random()*46); w=26; yy=np.arange(hh)/hh; wd=np.clip(.55+yy*3,.5,1.); s=.78+.3*np.sin(np.linspace(0,7,w)+fr.random()*6)
                for k_ in range(hh): z=int(w*(1-wd[k_])/2); im[y0+k_,x0+z:x0+w-z]=(c*s[:,None])[z:w-z]; ht[y0+k_,x0+z:x0+w-z]=-16
    elif i in (1,5): # provisions
        for q in range(4):
            y1=150+q*62; x0=X+34
            while x0<X+B-46: w=int(12+fr.random()*20); hh=int(26+fr.random()*24); item(x0,y1-hh,min(x0+w,X+B-36),y1); x0+=w+1
            rect(X+30,y1,X+B-30,y1+7,hexc('#8a6844'),-14,.7)
        rect(X+40,392,X+B-40,Hh,hexc('#5f4128' if i==1 else '#49606b'),-4,.6); rect(X+34,382,X+B-34,394,hexc('#a07a50'),2,.5)
        for q in range(9): item(X+60+q*44,356+fr.random()*6,X+84+q*44,382)
    elif i==3: # phones behind glass
        for r_ in range(3):
            for q in range(9): x0=X+48+q*46; y0=80+r_*76; rect(x0,y0,x0+28,y0+52,hexc('#101317'),-20,.1); rect(x0+3,y0+4,x0+25,y0+46,PC[fr.integers(10)]*.8+.12,-20,.1)
        rect(X+36,330,X+B-36,336,hexc('#dfe6e8'),0,.1); rect(X+36,336,X+B-36,Hh,hexc('#1f6fa8'),-2,.35); rect(X+90,372,X+B-90,430,hexc('#e9eef0'),0,.5); 
    elif i==4: # glazed boutique
        for q in range(3): 
            x0=X+62+q*150; c=PC[fr.integers(10)]*.8; yy,xx=np.mgrid[0:300,0:90]; body=((xx-45)/(24+10*np.sin(yy/300*6)))**2<1; reg=im[130:430,x0:x0+90]; sh=(1.1-.5*np.abs(xx-45)/40)[...,None]; reg[body]=(np.where(yy[...,None]<130,c,PC[7])*sh)[body]; hd=((xx-45)/13.)**2+((yy+0)/17.)**2<1; im[100:400,x0:x0+90][hd]=hexc('#6b4a34')
        ro[52:,X+26:X+B-26]=.05
        for q in (170,342): rect(X+q-6,52,X+q+6,Hh,hexc('#d9dcdc'),6,.3)
    else: # painted door and barred window
        im[52:,X+14:X+B-14]=wall[52:,X+14:X+B-14]; ht[52:,X+14:X+B-14]=0; ro[52:,X+14:X+B-14]=.86; rect(X+56,96,X+226,Hh,hexc('#27506e'),-10,.45); 
        for a,b_ in ((116,268),(292,470)): rect(X+76,a,X+134,b_,hexc('#1d3f58'),-14,.45); rect(X+148,a,X+206,b_,hexc('#1d3f58'),-14,.45)
        rect(X+286,110,X+452,298,hexc('#12181b'),-26,.12); 
        for q in range(8): rect(X+290+q*22,110,X+295+q*22,298,hexc('#e6e3da'),4,.5)
        rect(X+272,298,X+466,312,hexc('#cfc9bd'),12,.9)
    if i!=7: 
        frame(X); yy=np.exp(-np.linspace(0,3.2,Hh-52))[:,None,None]; reg=im[52:,X+26:X+B-26]; reg*=1.0+yy*.75; em[52:,X+26:X+B-26]=reg*np.array([1.,.8,.5])*(.35+yy)
ao=np.clip((nd.gaussian_filter(ht,16,mode='wrap')-ht)/36.,0,1); im*=(1-.45*ao[...,None]); foot=np.linspace(0,1,Hh)[:,None]**9; im*=1-.45*foot[...,None]
nx,ny=normal(nd.gaussian_filter(ht,1.1),.16); Image.fromarray((np.clip(im,0,1)*255).astype('uint8')).save(OUT+'shop_c.webp',quality=86,method=6); Image.fromarray((np.stack([nx*.5+.5,ny*.5+.5,ro],-1)*255).astype('uint8')).save(OUT+'shop_n.webp',quality=80,method=6); Image.fromarray((np.clip(em,0,1)*255).astype('uint8')).resize((2048,256),Image.LANCZOS).save(OUT+'shop_e.webp',quality=80,method=6)
