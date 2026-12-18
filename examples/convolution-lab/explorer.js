import * as d3 from 'd3';
import {createIcons,RotateCcw,ArrowLeftRight,Download,Play,Pause,ChevronLeft,ChevronRight,Spline,ChartNoAxesColumnIncreasing} from 'lucide';
import * as M from './model.js';
const $=id=>document.getElementById(id), C={x:'#087f8c',h:'#b57b08',positive:'#23825a',negative:'#d05c48',selected:'#8251ac',ink:'#18313b',grid:'#dce4e7'};
const icons={RotateCcw,ArrowLeftRight,Download,Play,Pause,ChevronLeft,ChevronRight,Spline,ChartNoAxesColumnIncreasing};
let p=M.preset(),t=2,view='overlap',selected=0,edit=0,rows=[],running=false,last=0,elapsed=0;
const f=v=>Math.abs(v)<1e-9?'0':Number(v.toPrecision(5)).toString();
const say=(id,s)=>$(id).textContent=s;
function options(id,items,value){$(id).replaceChildren(...items.map(([v,label])=>{const o=document.createElement('option');o.value=v;o.textContent=label;return o;}));$(id).value=value;}
function stop(){running=false;$('play').innerHTML='<i data-lucide="play"></i>';$('play').setAttribute('aria-label','Play sliding signal');createIcons({icons});}
function indices(){const seq=$('edit-sequence').value;edit=Math.min(edit,p[seq].length-1);options('edit-index',p[seq].map((_,i)=>[i,p[seq+'0']+i]),edit);$('amplitude').value=p[seq][edit];}
function sync(){
 const discrete=p.kind==='discrete';
 $('discrete').setAttribute('aria-pressed',discrete);$('continuous').setAttribute('aria-pressed',!discrete);
 $('discrete-controls').hidden=!discrete;$('continuous-controls').hidden=discrete;$('bridge').hidden=discrete;$('swap').hidden=!discrete;
 const labels={response:'Three-tap response',average:'Moving average',centered:'Centered smoother',edge:'Difference / edges',delay:'Delayed impulse',boxes:'Pulses to triangle',zero:'Zero input',decay:'Causal decay',gaussian:'Gaussian smoothing',cancel:'Signed cancellation',triangles:'Two triangles',impulse:'Narrow unit pulse'};
 options('example',Object.entries(discrete?M.DISCRETE:M.CONTINUOUS).map(([k])=>[k,labels[k]]),p.id);$('example').title=(discrete?M.DISCRETE:M.CONTINUOUS)[p.id];$('operation').value=p.op;
 for(const k of ['x0','h0','xWidth','hWidth','xShift','hShift','xGain','hGain','cells'])$(k).value=p[k];
 for(const k of ['xNorm','hNorm'])$(k).checked=p[k];$('hNorm').disabled=p.hShape==='bipolar';
 options('xShape',Object.entries(M.X_SHAPES),p.xShape);options('hShape',Object.entries(M.H_SHAPES),p.hShape);
 for(const k of ['x','h'])options(k+'-count',Array.from({length:9},(_,i)=>[i+1,i+1]),p[k].length);
 indices();const count=discrete?p.x.length:p.cells;selected=Math.min(selected,count-1);
 options('selected',Array.from({length:count},(_,i)=>[i,discrete?'k = '+(p.x0+i):'Cell '+(i+1)+' / '+count]),selected);
 if(p.op==='correlation')view='overlap';$('response-view').disabled=p.op==='correlation';
 $('overlap-view').setAttribute('aria-pressed',view==='overlap');$('response-view').setAttribute('aria-pressed',view==='response');
 say('h-width-label',p.hShape==='gaussian'?'h standard deviation':p.hShape==='decay'?'h time constant':'h width');
 const [lo,hi]=M.range(p);t=Math.max(lo,Math.min(hi,t));if(discrete)t=Math.round(t);
 Object.assign($('cursor'),{min:lo,max:hi,step:discrete?1:.001,value:t});
 say('cursor-label',discrete?'Output index n':'Output time t');
 say('formula',discrete?(p.op==='convolution'?'y[n] = Σₖ x[k] h[n-k]':'r[n] = Σₖ x[k] h[k-n]'):(p.op==='convolution'?'y(t) = ∫ x(τ) h(t-τ) dτ':'r(t) = ∫ x(τ) h(τ-t) dτ'));
 say('view-title',view==='response'?'Add scaled, shifted responses':p.op==='correlation'?'Slide, multiply, sum':'Flip, slide, multiply, sum');
 say('interpretation',view==='response'?(discrete?'Each input sample launches a scaled copy of h. At any n, their heights add to y[n].':'Each cell launches x(τⱼ) h(t-τⱼ) Δτ. Their finite sum approximates the integral.'):(discrete?'Hold x[k] fixed. Each output index selects a new alignment; add the vertical products.':'Hold x(τ) fixed. Each output time selects a new alignment; integrate the signed product area.'));
 say('moving-key',view==='response'?'Shifted response copies':p.op==='correlation'?(discrete?'h(k-n)':'h(τ-t)'):(discrete?'h(n-k)':'h(t-τ)'));
 say('inputs-title',view==='response'?'Contributions across output time':'The overlapping signals');
 say('transform-label',view==='response'?'Horizontal axis: output coordinate':discrete?'Horizontal axis: summation index k':'Horizontal axis: integration coordinate τ');
 say('products-title',discrete?'Pointwise products at n':'Signed product area at t');
 say('positive-label',discrete?'Positive terms':'Positive area');say('negative-label',discrete?'Negative terms':'Negative area');say('result-label',p.op==='convolution'?(discrete?'Output y[n]':'Output y(t)'):(discrete?'Correlation r[n]':'Correlation r(t)'));
 say('output-caption',discrete?'Full linear output, N+M-1 samples':'Adaptive continuous integral');
 say('output-note',discrete?'Zero outside the stored sequences. Full linear convolution uses zero-padded FFTs, not circular wraparound.':'Finite drawing window only. Gaussian and exponential tails remain in the integral wherever they overlap the input.');
 say('kernel-note',discrete?'Original indices. Σ h = '+f(M.sum(p.h)): '∫ h = '+f(M.areaOf(p,'h'))+'. Base normalization precedes gain. '+(p.hShape==='gaussian'?'Drawing: center ±4σ.':p.hShape==='decay'?'Drawing: first 6 time constants; tail continues.':p.hShape==='bipolar'?'Signed area zero; unit-area normalization is unavailable.':''));
 say('table-title',discrete?'Every contribution at this output index':'Midpoint contributions at this output time');
 say('table-note',discrete?'Exact sample products':'Finite cells, not the continuous reference');
 createIcons({icons});
}
function change(fn,resetTime=false){stop();try{const next=structuredClone(p);fn(next);p=M.validate(next);$('error').hidden=true;rows=M.output(p);if(resetTime){const[a,b]=M.range(p);t=p.kind==='discrete'?2:a+.43*(b-a);}sync();render();}catch(e){say('error',e.message);$('error').hidden=false;}}
function frame(id,xd,yd,xlabel){
 const canvas=$(id),w=Math.max(240,canvas.clientWidth),h=canvas.clientHeight,dpr=devicePixelRatio||1;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 const c=canvas.getContext('2d');c.scale(dpr,dpr);c.clearRect(0,0,w,h);const margin={l:49,r:16,t:16,b:30},x=d3.scaleLinear().domain(xd).range([margin.l,w-margin.r]),y=d3.scaleLinear().domain(yd).range([h-margin.b,margin.t]);
 c.font='11px system-ui';c.lineWidth=1;c.fillStyle=C.ink;
 for(const v of y.ticks(4)){c.strokeStyle=C.grid;c.beginPath();c.moveTo(x.range()[0],y(v));c.lineTo(x.range()[1],y(v));c.stroke();c.textAlign='right';c.fillText(f(v),margin.l-7,y(v)+4);}
 for(const v of x.ticks(w<450?4:8)){c.fillStyle=C.ink;c.textAlign='center';c.fillText(f(v),x(v),h-13);}
 c.strokeStyle='#7f959f';c.beginPath();c.moveTo(x.range()[0],y(0));c.lineTo(x.range()[1],y(0));c.stroke();c.textAlign='right';c.fillStyle=C.ink;c.fillText(xlabel,w-7,h-1);
 c.save();c.beginPath();c.rect(margin.l,margin.t,w-margin.l-margin.r,h-margin.t-margin.b);c.clip();
 return {c,x,y,finish:()=>c.restore()};
}
function bounds(vals){const m=Math.max(.2,...vals.map(Math.abs));return[-m*1.15,m*1.15];}
function curve(g,points,color,width=2,dash=[]){const{c,x,y}=g;c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);c.beginPath();d3.line().x(d=>x(d.t)).y(d=>y(d.y)).context(c)(points);c.stroke();c.setLineDash([]);}
function stems(g,points,color,offset=0,selectedIndex=-1){const{c,x,y}=g;points.forEach((d,i)=>{c.strokeStyle=i===selectedIndex?C.selected:color;c.fillStyle=c.strokeStyle;c.lineWidth=i===selectedIndex?3:2;c.beginPath();c.moveTo(x(d.t+offset),y(0));c.lineTo(x(d.t+offset),y(d.y));c.stroke();c.beginPath();c.arc(x(d.t+offset),y(d.y),3,0,2*Math.PI);c.fill();});}
function mark(g,coord,value){const{c,x,y}=g;c.strokeStyle=C.selected;c.lineWidth=1;c.setLineDash([4,3]);c.beginPath();c.moveTo(x(coord),y.range()[0]);c.lineTo(x(coord),y.range()[1]);c.stroke();c.setLineDash([]);c.fillStyle=C.selected;c.beginPath();c.arc(x(coord),y(value),4,0,2*Math.PI);c.fill();}
function grid(lo,hi,n=501,extra=[]){return [...Array.from({length:n},(_,i)=>lo+(hi-lo)*i/(n-1)),...extra.flatMap(v=>[v-1e-8,v,v+1e-8])].filter(v=>v>=lo&&v<=hi).sort((a,b)=>a-b);}
function drawKernel(){const discrete=p.kind==='discrete',dom=discrete?[p.h0-1,p.h0+p.h.length]:M.hWindow(p),pts=discrete?p.h.map((v,i)=>({t:p.h0+i,y:v})):grid(...dom,201,M.knots(p,'h')).map(t=>({t,y:M.signal(p,'h',t)})),g=frame('kernel',dom,bounds(pts.map(v=>v.y)),discrete?'k':'τ');if(discrete)stems(g,pts,C.h);else curve(g,pts,C.h);g.finish();}
function render(){
 const discrete=p.kind==='discrete',terms=discrete?M.discreteTerms(p,t):M.midpointTerms(p,t),parts=discrete?{positive:M.sum(terms.map(v=>Math.max(0,v.product))),negative:M.sum(terms.map(v=>Math.min(0,v.product)))}:M.continuousParts(p,t),value=parts.positive+parts.negative;
 say('cursor-value',f(t));$('cursor').value=t;for(const k of ['positive','negative'])say(k,f(parts[k]));say('result',f(value));drawKernel();
 const hw=M.hWindow(p),domain=discrete?[Math.min(p.x0,p.h0,-2)-p.h.length-1,Math.max(p.x0+p.x.length,p.h0+p.h.length)+p.h.length+1]:[p.xShift-Math.max(.5,hw[1]-hw[0]),p.xShift+p.xWidth+Math.max(.5,hw[1]-hw[0])];
 const X=discrete?p.x.map((y,i)=>({t:p.x0+i,y})):grid(...domain,501,M.knots(p,'x')).map(t=>({t,y:M.signal(p,'x',t)}));
 const H=discrete?p.h.map((y,i)=>({t:p.op==='convolution'?t-p.h0-i:t+p.h0+i,y})).sort((a,b)=>a.t-b.t):grid(...domain,501,M.knots(p,'h').map(v=>p.op==='convolution'?t-v:t+v)).map(tau=>({t:tau,y:M.signal(p,'h',p.op==='convolution'?t-tau:tau-t)}));
 if(view==='overlap'){
  const g=frame('overlap',domain,bounds([...X,...H].map(v=>v.y)),discrete?'k':'τ');if(discrete){stems(g,X,C.x,-.07,selected);stems(g,H,C.h,.07);}else{curve(g,X,C.x,2.5);curve(g,H,C.h,2.5);}g.finish();
 }else{
  const contributions=Array.from({length:discrete?p.x.length:p.cells},(_,i)=>rows.map(r=>({t:r.t,y:M.responseAt(p,i,r.t)}))),g=frame('overlap',M.range(p),bounds(contributions.flat().map(v=>v.y)),discrete?'n':'t');
  contributions.forEach((r,i)=>{if(i!==selected){if(discrete)stems(g,r,'#9eaeb5');else curve(g,r,'#b7c3c8',1);}});if(discrete)stems(g,contributions[selected],C.selected);else curve(g,contributions[selected],C.selected,3);mark(g,t,M.responseAt(p,selected,t));g.finish();
 }
 const prodDom=discrete?domain:[p.xShift-.05*p.xWidth,p.xShift+1.05*p.xWidth],prodPoints=discrete?terms.map(v=>({t:v.k,y:v.product})):grid(...prodDom,601,[...M.knots(p,'x'),...M.knots(p,'h').map(v=>p.op==='convolution'?t-v:t+v)]).map(tau=>({t:tau,y:M.productAt(p,t,tau)}));
 const productScale=discrete?Math.max(...p.x.map(Math.abs))*Math.max(...p.h.map(Math.abs)):Math.max(...X.map(v=>Math.abs(v.y)))*Math.max(...H.map(v=>Math.abs(v.y))),g=frame('product',prodDom,bounds([productScale]),discrete?'k':'τ');
 if(discrete){prodPoints.forEach((r,i)=>stems(g,[r],i===selected?C.selected:r.y>=0?C.positive:C.negative));}else{
  for(const sign of [1,-1]){g.c.beginPath();d3.area().x(d=>g.x(d.t)).y0(g.y(0)).y1(d=>g.y(sign===1?Math.max(0,d.y):Math.min(0,d.y))).context(g.c)(prodPoints);g.c.fillStyle=sign===1?'#23825a55':'#d05c4855';g.c.fill();}
  curve(g,prodPoints,C.ink,1.5);
  if($('rectangles').checked)terms.forEach((v,i)=>{g.c.fillStyle=i===selected?'#8251ac55':'#b57b0822';g.c.strokeStyle=i===selected?C.selected:C.h;const a=g.x(v.tau-v.dt/2),b=g.x(v.tau+v.dt/2),y=g.y(v.product),z=g.y(0);g.c.fillRect(a,Math.min(y,z),b-a,Math.abs(z-y));g.c.strokeRect(a,Math.min(y,z),b-a,Math.abs(z-y));});
 }g.finish();
 const out=frame('output',M.range(p),bounds(rows.map(v=>v.y)),discrete?'n':'t'),visible=$('complete').checked?rows:rows.filter(r=>r.t<=t);
 if(discrete)stems(out,visible,C.x);else curve(out,visible,C.x,2.5);mark(out,t,value);out.finish();
 $('table-head').innerHTML=discrete?'<tr><th>k</th><th>x[k]</th><th>h index</th><th>h value</th><th>Product</th></tr>':'<tr><th>Cell / τ midpoint</th><th>x(τ)</th><th>h value</th><th>Product</th><th>Product × Δτ</th></tr>';
 $('terms').replaceChildren(...terms.map((v,i)=>{const tr=document.createElement('tr');if(i===selected)tr.className='selected-row';const cells=discrete?[v.k,v.x,v.j,v.h,v.product]:[(i+1)+' / '+f(v.tau),v.x,v.h,v.product,v.weighted];cells.forEach(v=>{const td=document.createElement('td');td.textContent=typeof v==='number'?f(v):v;tr.append(td);});return tr;}));
 const approx=M.sum(terms.map(v=>discrete?v.product:v.weighted));$('total-row').innerHTML='<tr><th colspan="4">'+(discrete?'Sum = output':'Midpoint sum (approximation)')+'</th><td>'+f(approx)+'</td></tr>';
 if(!discrete){
  say('dx','Δτ = '+f(p.xWidth/p.cells));say('approx',f(approx));say('exact',f(value));say('error-value',f(approx-value));
  const convergence=[8,16,32,64,128].map(n=>({t:n,y:M.sum(M.midpointTerms({...p,cells:n},t).map(v=>v.weighted))})),scale=bounds([...convergence.map(v=>v.y),value]),cg=frame('convergence',[0,136],scale,'cells');curve(cg,[{t:8,y:value},{t:128,y:value}],C.x,2,[5,4]);stems(cg,convergence,C.h);cg.finish();
  say('sampling-note','Gold: midpoint sums. Dashed teal: continuous integral. The unweighted sum is '+f(M.sum(terms.map(v=>v.product)))+'; multiplying by Δτ gives '+f(approx)+'. Errors at jumps need not improve monotonically.');
 }
}
function move(value){t=Math.max(Number($('cursor').min),Math.min(Number($('cursor').max),value));if(p.kind==='discrete')t=Math.round(t);render();}
for(const kind of ['discrete','continuous'])$(kind).onclick=()=>{p=M.preset(kind);selected=edit=0;change(()=>{},true);};
$('example').onchange=()=>{p=M.preset(p.kind,$('example').value);selected=edit=0;change(()=>{},true);};
$('reset').onclick=()=>{p=M.preset(p.kind,p.id);selected=edit=0;change(()=>{},true);};
$('operation').onchange=()=>change(q=>q.op=$('operation').value,true);
for(const id of ['x0','h0','xWidth','hWidth','xShift','hShift','xGain','hGain','cells'])$(id).onchange=()=>change(q=>q[id]=Number($(id).value));
for(const id of ['xShape','hShape'])$(id).onchange=()=>change(q=>q[id]=$(id).value);
for(const id of ['xNorm','hNorm'])$(id).onchange=()=>change(q=>q[id]=$(id).checked);
for(const seq of ['x','h'])$(seq+'-count').onchange=()=>change(q=>q[seq]=Array.from({length:Number($(seq+'-count').value)},(_,i)=>q[seq][i]??0));
$('edit-sequence').onchange=()=>{edit=0;indices();};$('edit-index').onchange=()=>{edit=Number($('edit-index').value);indices();};
$('amplitude').onchange=()=>change(q=>q[$('edit-sequence').value][edit]=Number($('amplitude').value));
$('swap').onclick=()=>change(q=>{[q.x,q.h]=[q.h,q.x];[q.x0,q.h0]=[q.h0,q.x0];});
$('selected').onchange=()=>{selected=Number($('selected').value);render();};
for(const id of ['complete','rectangles'])$(id).onchange=render;
for(const v of ['overlap','response'])$(v+'-view').onclick=()=>{view=v;sync();render();};
$('cursor').oninput=()=>{stop();move(Number($('cursor').value));};
let dragging=false;
function pickOutput(e){const box=$('output').getBoundingClientRect(),[lo,hi]=M.range(p);stop();move(lo+(hi-lo)*(e.clientX-box.left-49)/(box.width-65));}
$('output').onpointerdown=e=>{dragging=true;$('output').setPointerCapture(e.pointerId);pickOutput(e);};
$('output').onpointermove=e=>{if(dragging)pickOutput(e);};
$('output').onpointerup=$('output').onpointercancel=()=>dragging=false;
for(const [id,sign]of [['back',-1],['forward',1]])$(id).onclick=()=>{stop();move(t+sign*(p.kind==='discrete'?1:.05));};
$('play').onclick=()=>{if(running){stop();return;}if(t>=Number($('cursor').max))t=Number($('cursor').min);running=true;last=performance.now();elapsed=0;$('play').innerHTML='<i data-lucide="pause"></i>';$('play').setAttribute('aria-label','Pause sliding signal');createIcons({icons});requestAnimationFrame(tick);};
function tick(now){if(!running)return;const dt=now-last;last=now;elapsed+=dt;if(p.kind==='discrete'){if(elapsed>=550){elapsed=0;move(t+1);}}else if(elapsed>=70){const d=elapsed;elapsed=0;move(t+(Number($('cursor').max)-Number($('cursor').min))*d/10000);}if(t>=Number($('cursor').max))stop();else requestAnimationFrame(tick);}
$('download').onclick=()=>{const blob=new Blob([M.csv(p)],{type:'text/csv'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='convolution-'+p.kind+'-'+p.op+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
rows=M.output(p);sync();render();let resize;new ResizeObserver(()=>{clearTimeout(resize);resize=setTimeout(render,100);}).observe($('overlap'));
