import FFT from 'fft.js';
import {Solver} from 'odex';
export const DISCRETE={response:'Asymmetric three-tap response',average:'Causal moving average',centered:'Centered smoother (noncausal)',edge:'Difference / edges',delay:'Delayed impulse',boxes:'Two pulses make a triangle',zero:'Zero input'};
export const CONTINUOUS={boxes:'Two pulses make a triangle',decay:'Pulse into a causal decay',gaussian:'Two pulses, Gaussian smoothing',cancel:'Signed kernel: cancellation',triangles:'Two triangular signals',impulse:'Narrow unit-area pulse'};
export const X_SHAPES={box:'Rectangle',triangle:'Triangle',double:'Two separated pulses'};
export const H_SHAPES={box:'Rectangle',triangle:'Triangle',decay:'Causal exponential',gaussian:'Gaussian',bipolar:'Positive / negative pulse'};
export function preset(kind='discrete',id=kind==='discrete'?'response':'boxes'){
 if(!Object.hasOwn(kind==='discrete'?DISCRETE:CONTINUOUS,id))throw new RangeError('Unknown example.');
 const p={kind,id,op:'convolution',x:[1,2,1,0,0],h:[1,.5,.25],x0:0,h0:0,xShape:'box',hShape:'box',xWidth:2,hWidth:2,xShift:0,hShift:0,xGain:1,hGain:1,xNorm:false,hNorm:true,cells:16};
 if(kind==='discrete'){
  if(id==='average'){p.x=[0,0,1,3,1,0,0];p.h=[1/3,1/3,1/3];}
  if(id==='centered'){p.x=[0,0,1,3,1,0,0];p.h=[.25,.5,.25];p.h0=-1;}
  if(id==='edge'){p.x=[0,0,1,1,1,0];p.h=[1,-1];}
  if(id==='delay'){p.x=[0,0,1,0,0];p.h0=1;}
  if(id==='boxes'){p.x=[1,1,1];p.h=[1,1,1];}
  if(id==='zero')p.x=[0,0,0,0,0];
 }else{
  if(id==='decay'){p.xWidth=1;p.hShape='decay';p.hWidth=.7;}
  if(id==='gaussian'){p.xShape='double';p.hShape='gaussian';p.hWidth=.3;}
  if(id==='cancel'){p.hShape='bipolar';p.hWidth=1;p.hNorm=false;}
  if(id==='triangles'){p.xShape='triangle';p.hShape='triangle';p.hWidth=1.5;}
  if(id==='impulse'){p.xWidth=.25;p.xShift=-.125;p.xNorm=true;p.hShape='triangle';p.hWidth=2;}
 }
 return validate(p);
}
export function validate(raw){
 const p=structuredClone(raw);
 if(!['discrete','continuous'].includes(p.kind)||!['convolution','correlation'].includes(p.op)||!Object.hasOwn(X_SHAPES,p.xShape)||!Object.hasOwn(H_SHAPES,p.hShape))throw new RangeError('Unknown signal or operation.');
 for(const arr of [p.x,p.h])if(!Array.isArray(arr)||arr.length<1||arr.length>9||arr.some(v=>!Number.isFinite(v)||Math.abs(v)>4))throw new RangeError('Use 1-9 samples with amplitudes from -4 to +4.');
 for(const k of ['x0','h0'])if(!Number.isInteger(p[k])||Math.abs(p[k])>4)throw new RangeError('Sequence first indices must be integers from -4 to +4.');
 for(const [k,lo,hi]of [['xWidth',.05,3],['hWidth',.1,3],['xShift',-2,2],['hShift',-2,2],['xGain',-2,2],['hGain',-2,2]])if(!Number.isFinite(p[k])||p[k]<lo||p[k]>hi)throw new RangeError(k+' must be between '+lo+' and '+hi+'.');
 if(![8,16,32,64,128].includes(p.cells)||typeof p.xNorm!=='boolean'||typeof p.hNorm!=='boolean')throw new RangeError('Invalid sampling or normalization setting.');
 if(p.hShape==='bipolar')p.hNorm=false;
 return p;
}
export const sum=a=>a.reduce((s,x)=>s+x,0);
export function at(values,start,k){return Number.isInteger(k)&&k>=start&&k<start+values.length?values[k-start]:0;}
export function discreteTerms(p,n){return p.x.map((x,i)=>{const k=p.x0+i,j=p.op==='convolution'?n-k:k-n,h=at(p.h,p.h0,j);return{k,x,h,product:x*h,j};});}
export function discreteOutput(p){
 const h=p.op==='correlation'?[...p.h].reverse():p.h,n=p.x.length+h.length-1;
 let size=2;while(size<n)size*=2;
 const fft=new FFT(size),a=fft.createComplexArray(),b=fft.createComplexArray(),product=fft.createComplexArray(),out=fft.createComplexArray();
 const ax=Array(size).fill(0),bh=Array(size).fill(0);p.x.forEach((v,i)=>ax[i]=v);h.forEach((v,i)=>bh[i]=v);
 fft.realTransform(a,ax);fft.completeSpectrum(a);fft.realTransform(b,bh);fft.completeSpectrum(b);
 for(let i=0;i<2*size;i+=2){product[i]=a[i]*b[i]-a[i+1]*b[i+1];product[i+1]=a[i]*b[i+1]+a[i+1]*b[i];}
 fft.inverseTransform(out,product);
 const start=p.op==='convolution'?p.x0+p.h0:p.x0-p.h0-p.h.length+1;
 return Array.from({length:n},(_,i)=>({t:start+i,y:out[2*i]}));
}
export function shape(kind,u,w){
 if(kind==='gaussian')return Math.exp(-.5*(u/w)**2);
 if(kind==='decay')return u>=0?Math.exp(-u/w):0;
 if(u<0||u>=w)return 0;
 if(kind==='box')return 1;
 if(kind==='triangle')return 1-Math.abs(2*u/w-1);
 if(kind==='double')return u<w/3||u>=2*w/3?1:0;
 if(kind==='bipolar')return u<w/2?1:-1;
 throw new RangeError('Unknown shape.');
}
export function baseArea(kind,w){return kind==='triangle'?w/2:kind==='double'?2*w/3:kind==='gaussian'?Math.sqrt(2*Math.PI)*w:kind==='bipolar'?0:w;}
export function signal(p,which,t){
 const kind=p[which+'Shape'],w=p[which+'Width'],area=baseArea(kind,w),norm=p[which+'Norm']&&area!==0?area:1;
 return p[which+'Gain']*shape(kind,t-p[which+'Shift'],w)/norm;
}
export function areaOf(p,which){const area=baseArea(p[which+'Shape'],p[which+'Width']);return p[which+'Gain']*(p[which+'Norm']&&area!==0?1:area);}
export function knots(p,which){
 const kind=p[which+'Shape'],w=p[which+'Width'],s=p[which+'Shift'];
 return kind==='gaussian'?[]:kind==='decay'?[s]:kind==='triangle'||kind==='bipolar'?[s,s+w/2,s+w]:kind==='double'?[s,s+w/3,s+2*w/3,s+w]:[s,s+w];
}
export function hWindow(p){const s=p.hShift,w=p.hWidth;return p.hShape==='gaussian'?[s-4*w,s+4*w]:[s,s+(p.hShape==='decay'?6*w:w)];}
export function range(p){
 if(p.kind==='discrete'){const d=discreteOutput(p);return[d[0].t-1,d.at(-1).t+1];}
 const[a,b]=hWindow(p),lo=p.op==='convolution'?p.xShift+a:p.xShift-b,hi=p.op==='convolution'?p.xShift+p.xWidth+b:p.xShift+p.xWidth-a,pad=.08*(hi-lo);
 return[lo-pad,hi+pad];
}
export function productAt(p,t,tau){return signal(p,'x',tau)*signal(p,'h',p.op==='convolution'?t-tau:tau-t);}
export function continuousParts(p,t){
 if(!Number.isFinite(t))throw new RangeError('Time must be finite.');
 const a=p.xShift,b=a+p.xWidth,cuts=[a,b,...knots(p,'x'),...knots(p,'h').map(v=>p.op==='convolution'?t-v:t+v)].filter(v=>v>=a&&v<=b).sort((x,y)=>x-y);
 let positive=0,negative=0;
 for(let i=1;i<cuts.length;i++){
  const lo=cuts[i-1],hi=cuts[i],width=hi-lo;if(width<1e-13)continue;
  // One-sided endpoint values avoid sampling a jump from the adjacent piece.
  const solver=new Solver(1);solver.absoluteTolerance=solver.relativeTolerance=1e-10;solver.maxStepSize=.2;
  const answer=solver.solve(s=>{const tau=lo+width*Math.max(1e-12,Math.min(1-1e-12,s));return[width*productAt(p,t,tau)];},0,[0],1);
  if(answer.outcome!==0||!Number.isFinite(answer.y[0]))throw new Error('Continuous integration failed.');
  if(answer.y[0]>=0)positive+=answer.y[0];else negative+=answer.y[0];
 }
 return {positive,negative,value:positive+negative};
}
export function continuousValue(p,t){return continuousParts(p,t).value;}
export function midpointTerms(p,t){const dt=p.xWidth/p.cells;return Array.from({length:p.cells},(_,i)=>{const tau=p.xShift+(i+.5)*dt,x=signal(p,'x',tau),h=signal(p,'h',p.op==='convolution'?t-tau:tau-t);return{k:i,tau,x,h,product:x*h,dt,weighted:x*h*dt};});}
export function output(p,count=161){if(p.kind==='discrete')return discreteOutput(p);const[lo,hi]=range(p);return Array.from({length:count},(_,i)=>{const t=lo+(hi-lo)*i/(count-1);return{t,y:continuousValue(p,t)};});}
export function responseAt(p,index,t){
 if(p.kind==='discrete'){const k=p.x0+index;return p.x[index]*at(p.h,p.h0,t-k);}
 const dt=p.xWidth/p.cells,tau=p.xShift+(index+.5)*dt;return signal(p,'x',tau)*signal(p,'h',t-tau)*dt;
}
export function csv(p){
 const rows=['coordinate,output,operation,domain'];for(const row of output(p))rows.push([row.t,row.y,p.op,p.kind].join(','));return rows.join('\n')+'\n';
}
