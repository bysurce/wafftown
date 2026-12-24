import {MeshoptSimplifier as S} from 'meshoptimizer'; import fs from 'fs'; await S.ready;
const jobs=JSON.parse(fs.readFileSync(process.argv[2])); const out=[];
for(const j of jobs){const P=new Float32Array(j.p),A=new Float32Array(j.a),I=new Uint32Array(j.i);const [r]=S.simplifyWithAttributes(I,P,3,A,j.an,j.w,null,Math.min(I.length,j.t*3),1,j.lock?['LockBorder']:[]);out.push(Array.from(r));}
fs.writeFileSync(process.argv[3],JSON.stringify(out));
