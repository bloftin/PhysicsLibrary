import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as M from '../model.js';
const near=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
test('732 Julia 256-bit reference points, derivatives, angles and determinants',()=>{
 const lines=readFileSync(new URL('../reference.csv',import.meta.url),'utf8').trim().split('\n'),keys=lines.shift().split(',');assert.equal(lines.length,732);
 for(const row of lines){const a=Object.fromEntries(row.split(',').map((v,i)=>[keys[i],v])),p={...M.preset(a.example),u:Number(a.u)},q=M.geometry(p);
  for(const key of ['R','r','psi','phi','x','y','z','J','Rp','volume','pitch']){if(a[key]==='')assert.equal(q[key],null,key);else near(q[key],Number(a[key]),2e-9);}
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){const s=a['b'+i+j];if(s!=='')near(q.basis[i][j],Number(s),2e-9);else assert.equal(q.basis,null);}
  for(let i=0;i<3;i++){if(a['a'+['01','02','12'][i]]==='')assert.ok(q.angles===null||q.angles[i]===null);else near(q.angles[i],Number(a['a'+['01','02','12'][i]]),3e-7);}
 }
});
test('article forward and inverse examples',()=>{const a=M.point(M.preset('ornament'));near(a.x,.225);near(a.y,.225*Math.sqrt(3));near(a.z,.5);const p=M.preset('inverse'),b=M.inverse(p,0,-.2,1);near(b.rho,.5);near(b.theta/M.DEG,210);const q=M.geometry(M.preset('lights'));near(q.x,-.45);near(q.y,0);near(q.pitch,.8);});
test('round trips, quadrant recovery and angular seam',()=>{for(const N of [-5,-1/3,0,2.25,5])for(const theta of [-.01,0,.4,Math.PI,2*M.TAU-.01])for(const u of [0,.2,.8,.999]){const p={...M.preset(),theta,N,u,rho:.73},q=M.point(p),v=M.inverse(p,q.x,q.y,q.z);near(v.rho,p.rho,2e-9);near(Math.sin(v.theta-theta),0,1e-9);}near(M.wrap(-Math.PI/2),3*Math.PI/2);});
test('coordinate derivatives agree with independent central finite differences',()=>{for(const profile of ['power','cylinder'])for(const N of [-3,0,3])for(const power of [.6,1,2.5]){const p={...M.preset(),profile,N,p:power,u:.4},g=M.geometry(p),eps=1e-6;for(let i=0;i<3;i++){const a={...p},b={...p},key=['rho','theta','u'][i];a[key]+=eps/(i===2?p.H:1);b[key]-=eps/(i===2?p.H:1);const qa=M.point(a),qb=M.point(b);for(const[j,c]of ['x','y','z'].entries())near((qa[c]-qb[c])/(2*eps),g.basis[i][j],2e-7);}}});
test('Jacobian triple product, invariant envelope and volumes',()=>{for(const id of Object.keys(M.PRESETS)){const p=M.preset(id),q=M.geometry(p),r=M.geometry({...p,N:-4.5});near(q.R,r.R);near(q.J,r.J);near(q.volume,r.volume);if(q.basis)near(M.dot(M.cross(q.basis[0],q.basis[1]),q.basis[2]),q.J);}
 const c=M.geometry(M.preset('cone'));near(c.volume,Math.PI*.8**2*2/3);near(M.geometry(M.preset('cylinder')).volume,Math.PI*.8**2*2);
});
test('singular axis/apex, cylinder cap and no-chart inverse',()=>{const p=M.preset();let r=M.inverse(p,0,0,1);assert.equal(r.rho,0);assert.equal(r.theta,null);r=M.inverse(p,0,0,p.H);assert.equal(r.status,'apex');assert.equal(r.rho,null);r=M.inverse(p,.1,0,p.H);assert.equal(r.status,'no-chart');assert.equal(r.rho,null);assert.equal(M.geometry(M.preset('apex')).Rp,null);const c=M.preset('cylinder');assert.ok(M.inverse(c,.1,0,c.H).rho>0);assert.equal(M.geometry({...c,u:1}).status,'inside');});
test('taper and twist create distinct nonorthogonality',()=>{const a=M.geometry(M.preset('cone'));near(a.angles[0],90);assert.ok(a.angles[1]>90);near(a.angles[2],90);const b=M.geometry(M.preset('twisted'));near(b.angles[1],90);assert.ok(b.angles[2]<90);const c=M.geometry({...M.preset('twisted'),N:-2});assert.ok(c.angles[2]>90);});
test('curves, winding handedness, pitch, units and validation',()=>{const p=M.preset();for(const kind of ['rho','theta','height'])assert.equal(M.coordinateCurve(p,kind).length,241);const circle=M.coordinateCurve(p,'theta');near(circle[0].x,circle.at(-1).x);near(circle[0].y,circle.at(-1).y);const h=M.coordinateCurve(p,'height');near(h.at(-1).r,0);const a=M.point({...p,theta:0,u:.01,N:1}),b=M.point({...p,theta:0,u:.01,N:-1});assert.ok(a.y>0&&b.y<0);assert.equal(M.geometry({...p,N:0}).pitch,null);assert.equal(M.geometry({...p,rho:1.1}).status,'outside');
 for(const patch of [{H:0},{R0:NaN},{p:0},{N:6},{u:1.01},{rho:-1},{profile:'tiers'}])assert.throws(()=>M.parameters({...p,...patch}));assert.throws(()=>M.inverse(p,0,0,p.H+.1));assert.throws(()=>M.inverse(p,Infinity,0,1));assert.throws(()=>M.inverse(p,Number.MAX_VALUE,Number.MAX_VALUE,1));assert.throws(()=>M.inverse({...p,p:3},Number.MAX_VALUE,0,p.H*(1-1e-10)));assert.equal(M.csv(p).trim().split('\n').length,122);
});
