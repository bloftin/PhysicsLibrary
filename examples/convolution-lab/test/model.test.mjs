import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as M from '../model.js';
const near=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
function reference(file){return readFileSync(new URL('../'+file,import.meta.url),'utf8').trim().split('\n').slice(1).map(s=>s.split(','));}
test('102 exact-rational Julia reference rows against FFT convolution and correlation',()=>{
 const refs=reference('discrete.csv');assert.equal(refs.length,102);
 for(const [id,op,t,y]of refs){const p=M.preset('discrete',id);p.op=op;near(M.discreteOutput(p).find(r=>r.t===Number(t)).y,Number(y),2e-12);}
});
test('972 independent Julia Gauss-Legendre reference rows against adaptive ODEX',()=>{
 const refs=reference('continuous.csv');assert.equal(refs.length,972);
 for(const [id,op,t,y]of refs){const p=M.preset('continuous',id);p.op=op;near(M.continuousValue(p,Number(t)),Number(y),2e-8);}
});
test('negative indices, full support, direct sums, commutation, area and correlation reversal',()=>{
 for(const id of Object.keys(M.DISCRETE))for(const x0 of [-4,0,4])for(const h0 of [-4,1,4]){
  const p={...M.preset('discrete',id),x0,h0},a=M.discreteOutput(p),swapped={...p,x:p.h,h:p.x,x0:h0,h0:x0},b=M.discreteOutput(swapped);
  assert.equal(a.length,p.x.length+p.h.length-1);near(M.sum(a.map(v=>v.y)),M.sum(p.x)*M.sum(p.h));
  a.forEach((v,i)=>{near(v.y,M.sum(M.discreteTerms(p,v.t).map(v=>v.product)));assert.equal(v.t,b[i].t);near(v.y,b[i].y);});
  near(M.sum(M.discreteTerms(p,a[0].t-1).map(v=>v.product)),0);
  const c=M.discreteOutput({...p,op:'correlation'}),d=M.discreteOutput({...swapped,op:'correlation'}).reverse();
  c.forEach((v,i)=>{near(v.y,d[i].y);near(v.t,-d[i].t);near(v.y,M.sum(M.discreteTerms({...p,op:'correlation'},v.t).map(v=>v.product)));});
 }
});
test('single-sample signed impulses, zero and gain linearity',()=>{
 const p={...M.preset(),x:[-2],h:[3],x0:-2,h0:3};assert.deepEqual(M.discreteOutput(p),[{t:1,y:-6}]);
 assert.ok(M.discreteOutput(M.preset('discrete','zero')).every(r=>Math.abs(r.y)<1e-12));
 const q=M.preset();M.discreteOutput({...q,x:q.x.map(v=>-2*v)}).forEach((r,i)=>near(r.y,-2*M.discreteOutput(q)[i].y));
});
test('analytic continuous pulse triangle, exponential response and signed cancellation',()=>{
 for(let t=-1;t<6;t+=.07){near(M.continuousValue(M.preset('continuous'),t),Math.max(0,1-Math.abs(t-2)/2));const d=M.preset('continuous','decay'),expected=t<=0?0:t<1?-Math.expm1(-t/.7):Math.exp(-(t-1)/.7)-Math.exp(-t/.7);near(M.continuousValue(d,t),expected);}
 const parts=M.continuousParts(M.preset('continuous','cancel'),1.5);near(parts.value,0);near(parts.positive,.5);near(parts.negative,-.5);
});
test('midpoint factor, shifted response sum and approximation convergence',()=>{
 const p=M.preset('continuous');for(const n of [8,16,32,64,128]){const q={...p,cells:n},v=M.midpointTerms(q,1.3);near(M.sum(v.map(r=>r.weighted)),M.sum(v.map(r=>r.product))*p.xWidth/n);near(M.sum(v.map((_,i)=>M.responseAt(q,i,1.3))),M.sum(v.map(r=>r.weighted)));}
 const err=n=>Math.abs(M.sum(M.midpointTerms({...p,cells:n},1.3).map(r=>r.weighted))-.65);assert.ok(err(128)<err(8));
});
test('normalization, shifts, gain, cancellation and non-truncated tails',()=>{
 const p=M.preset('continuous');near(M.areaOf(p,'x'),2);near(M.areaOf(p,'h'),1);
 const q={...p,xShift:.4,hShift:-.2,xGain:-2,hGain:.5};near(M.continuousValue(q,1.7),-M.continuousValue(p,1.5));
 assert.equal(M.validate({...p,hShape:'bipolar',hNorm:true}).hNorm,false);
 const d=M.preset('continuous','decay');assert.ok(M.continuousValue(d,12)>0);const g=M.preset('continuous','gaussian');assert.ok(M.continuousValue(g,4)>0);
 const pulse=M.preset('continuous','impulse');near(M.areaOf({...pulse,xWidth:.05},'x'),1);near(M.signal({...pulse,xWidth:.05},'x',pulse.xShift+.025),20);
});
test('continuous operation and arbitrary settings stay finite and bilinear',()=>{
 for(const xShape of Object.keys(M.X_SHAPES))for(const hShape of Object.keys(M.H_SHAPES))for(const op of ['convolution','correlation']){
  const p=M.validate({...M.preset('continuous'),xShape,hShape,op,xWidth:.55,hWidth:.37,xShift:-.6,hShift:.3});
  for(const t of [-1,0,.2,1]){const y=M.continuousValue(p,t);assert.ok(Number.isFinite(y));near(M.continuousValue({...p,xGain:-1.5,hGain:.7},t),-1.05*y,3e-9);}
 }
});
test('reject invalid controls and export complete coordinates',()=>{
 for(const patch of [{x:[]},{h:[NaN]},{x0:.1},{xWidth:0},{hWidth:Infinity},{cells:4},{op:'circular'}])assert.throws(()=>M.validate({...M.preset(),...patch}));
 assert.equal(M.csv(M.preset()).trim().split('\n').length,8);assert.equal(M.csv(M.preset('continuous')).trim().split('\n').length,162);
});
test('continuous extreme widths, gains and shifts remain finite',()=>{
 for(const hShape of Object.keys(M.H_SHAPES))for(const width of [.1,3]){
  const p=M.validate({...M.preset('continuous'),xWidth:.05,xNorm:true,hShape,hWidth:width,xGain:-2,hGain:2,xShift:2,hShift:-2});
  for(const t of [0,.03,1,3])assert.ok(Number.isFinite(M.continuousValue(p,t)));
 }
});
