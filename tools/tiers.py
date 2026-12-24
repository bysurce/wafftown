"""Makes the light first-load copies of every texture (public/tx/s), half-size copies for phones (public/tx/m), and
splits and squeezes the people and map data. Run after bake_textures.py / build_people.py / build_map.mjs."""
import glob,os,json,struct,gzip
from PIL import Image
R=__file__.rsplit('/tools',1)[0]+'/public/'; os.makedirs(R+'tx/s',exist_ok=True); os.makedirs(R+'tx/m',exist_ok=True); tot={'s':0,'m':0,'l':0}
for f in sorted(glob.glob(R+'tx/*.webp')):
    n=os.path.basename(f); im=Image.open(f).convert('RGB'); nm=n.endswith(('_n.webp','_m.webp'))
    for t,k,q in (('s',4,58 if nm else 50),('m',2,72)):
        o=R+f'tx/{t}/{n}'; im.resize((im.width//k,im.height//k),Image.LANCZOS).save(o,quality=q,method=6); tot[t]+=os.path.getsize(o)
    tot['l']+=os.path.getsize(f)
p=R+'people.bin'
if os.path.exists(p):
    b=open(p,'rb').read(); n=struct.unpack('<I',b[:4])[0]; M=json.loads(b[4:4+n]); B=b[4+n:]; st={l:min(v['i'] for k,v in M['pieces'].items() if k.startswith(l+'/')) for l in ('x','hi','lo')}; M['at']=st; en={'x':st['hi'],'hi':st['lo'],'lo':len(B)}
    for l in st: open(R+f'people_{l}.gzb','wb').write(gzip.compress(B[st[l]:en[l]],9)); 
    json.dump(M,open(R+'people.json','w'),separators=(',',':')); os.remove(p)
p=R+'warri.bin'
if os.path.exists(p): open(R+'warri.gzb','wb').write(gzip.compress(open(p,'rb').read(),9)); os.remove(p)
print({k:v//1024 for k,v in tot.items()},{f:os.path.getsize(R+f)//1024 for f in os.listdir(R) if f.endswith(('gzb','json'))})
