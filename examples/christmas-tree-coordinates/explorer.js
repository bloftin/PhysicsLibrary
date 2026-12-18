import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {scaleLinear,line} from 'd3';
import {createIcons,RotateCcw,Scan,Download,Play,Pause,ChevronLeft,ChevronRight,ArrowRight} from 'lucide';
import * as M from './model.js';
const $=id=>document.getElementById(id),colors={green:'#23684e',red:'#b63852',gold:'#b17c11',blue:'#256d9f',muted:'#7c8c8c',purple:'#855a9c'};
const iconSet={RotateCcw,Scan,Download,Play,Pause,ChevronLeft,ChevronRight,ArrowRight};
const fmt=(x,d=4)=>x===null?'undefined':Math.abs(x)<1e-10?'0':Math.abs(x)<.0001?x.toExponential(2):Number(x.toFixed(d)).toString();
const text=(id,value)=>$(id).textContent=value;
let p=M.preset(),mode='point',sceneView,running=false,lastTime=0,topScales,sideScales,shapeKey='',renderTimer;
const definitions=[['rho','Radial depth ρ',0,1.5,.01,'point-fields'],['theta','Relative angle θ (°)',0,360,1,'point-fields'],['u','Height z / H',0,1,.005,'point-fields'],['H','Height H (m)',.5,4,.05,'shape-fields'],['R0','Base radius R₀ (m)',.2,1.5,.05,'shape-fields'],['p','Taper exponent p',.5,3,.05,'shape-fields'],['N','Winding N (turns)',-5,5,.05,'shape-fields']];
function icons(){createIcons({icons:iconSet});}
function stop(){running=false;$('play').innerHTML='<i data-lucide="play"></i>';$('play').title='Trace coordinate curve';$('play').setAttribute('aria-label','Trace coordinate curve');icons();}
function setMode(v){mode=v;for(const name of ['point','curves','basis'])$(name+'-mode').setAttribute('aria-pressed',String(name===v));display();}
function update(fn){stop();try{const q={...p};fn(q);p=M.parameters(q);$('error').hidden=true;display();}catch(e){text('error',e.message);$('error').hidden=false;}}
for(const [key,label,min,max,step,host]of definitions){
 const div=document.createElement('div');div.className='control';const head=document.createElement('div');head.className='control-head';const lab=document.createElement('label');lab.htmlFor=key+'-number';lab.textContent=label;
 const number=document.createElement('input');Object.assign(number,{id:key+'-number',type:'number',min,max,step:'any'});head.append(lab,number);const slider=document.createElement('input');Object.assign(slider,{id:key,type:'range',min,max,step:'any'});slider.setAttribute('aria-label',label);div.append(head,slider);$(host).append(div);
 for(const input of [number,slider])input.addEventListener('input',()=>{if(input.value.trim()===''){text('error','Enter a finite '+label+'.');$('error').hidden=false;return;}const value=Number(input.value);if(!Number.isFinite(value)||value<min||value>max){text('error',label+': use '+min+' to '+max+'.');$('error').hidden=false;return;}stop();p={...p,[key]:key==='theta'?value*M.DEG:value};$('error').hidden=true;clearTimeout(renderTimer);renderTimer=setTimeout(display,20);});
}
for(const [id,label]of Object.entries(M.PRESETS)){const o=document.createElement('option');o.value=id;o.textContent=label;$('example').append(o);}
$('example').onchange=()=>{stop();p=M.preset($('example').value);shapeKey='';display();sceneView?.reset();resetInverse();};
$('reset').onclick=()=>{stop();p=M.preset(p.id);shapeKey='';display();sceneView?.reset();resetInverse();};
$('profile').onchange=()=>update(q=>q.profile=$('profile').value);
for(const name of ['point','curves','basis'])$(name+'-mode').onclick=()=>setMode(name);
for(const id of ['surface','envelope','grid','strand','bulbs','curve'])$(id).onchange=()=>{stop();display();};
$('camera').onclick=()=>sceneView?.reset();
$('download').onclick=()=>{const url=URL.createObjectURL(new Blob([M.csv(p)],{type:'text/csv'})),a=document.createElement('a');a.href=url;a.download='christmas-tree-height-curve.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
function sync(){
 for(const [key]of definitions){const v=key==='theta'?M.wrap(p.theta)/M.DEG:p[key];$(key).value=v;if(document.activeElement!==$(key+'-number'))$(key+'-number').value=Number(v.toFixed(7));}
 $('p').disabled=$('p-number').disabled=p.profile==='cylinder';$('profile').value=p.profile;$('example').value=p.id;
}
function display(){
 const q=M.geometry(p);sync();$('curve-key').hidden=mode!=='curves';$('basis-key').hidden=mode!=='basis';text('state',({inside:'Inside the envelope',boundary:'On the envelope',outside:'Outside the envelope',axis:'Axis: angle is not unique',apex:'Apex: coordinate labels collapse'})[q.status]);
 text('scene-title',mode==='basis'?'Coordinate directions at the ornament':mode==='curves'?'One label varies; two stay fixed':'An ornament in a tapered grid');
 text('scene-label','z = '+fmt(q.z,3)+' m · ρ = '+fmt(p.rho,3)+' · θ = '+fmt(M.wrap(p.theta)/M.DEG,2)+'°');
 text('R',fmt(q.R)+' m');text('r',fmt(q.r)+' m');text('xyz','('+[q.x,q.y,q.z].map(v=>fmt(v,5)).join(', ')+')');
 text('mapping','r = ρR(z); φ = θ + ψ(z); (x,y,z) = (r cos φ, r sin φ, z). '+(q.status==='apex'?'At this apex the forward point exists, but the inverse radial and angular labels are not unique.':q.status==='axis'?'On the axis the displayed θ is a chosen label, not a recoverable physical direction.':'The envelope stays fixed when only the winding changes.'));
 text('angles',q.r===0?'Physical azimuth is undefined here. ψ = '+fmt(q.psi/M.DEG,2)+'° is still a specified reference label.':'θ = '+fmt(M.wrap(p.theta)/M.DEG,2)+'° + ψ = '+fmt(q.psi/M.DEG,2)+'° gives unwrapped φ = '+fmt(q.phi/M.DEG,2)+'°, equivalent to '+fmt(M.wrap(q.phi)/M.DEG,2)+'°.');
 text('taper',q.Rp===null?'The profile slope diverges at this apex (p < 1); no finite taper angle is defined.':'Local taper α = atan(-R′) = '+fmt(Math.atan(-q.Rp)/M.DEG,2)+'° from vertical. The dashed comparison r = '+fmt(.3*p.R0,3)+' m is constant in physical distance, not in normalized depth.');
 text('curve-caption',$('curve').value==='height'?'Selected height curve: ρ and θ stay fixed; z increases.':$('curve').value==='theta'?'Selected angular curve: ρ and z stay fixed; θ increases.':'Selected radial curve: θ and z stay fixed; ρ increases from 0 to 1.');
 text('jacobian',fmt(q.J,6));text('pitch',q.pitch===null?'No winding':fmt(q.pitch)+' m');text('volume',fmt(q.volume)+' m³');
 text('regularity',q.status==='apex'||q.status==='axis'?'Singular coordinate labels; J = 0':'Locally regular angular branch');
 text('basis-note',q.basis?'aρ = ∂r/∂ρ, aθ = ∂r/∂θ, az = ∂r/∂z. 3D arrows show normalized directions: cranberry aρ, blue aθ, gold az. At the axis the angular tangent vanishes.':'At the collapsed apex no regular coordinate basis is reported. For p < 1 the height derivative is also unbounded.');
 $('basis-table').replaceChildren(...['aρ','aθ','az'].map((label,i)=>{const tr=document.createElement('tr');[label,q.basis?'('+q.basis[i].map(v=>fmt(v,5)).join(', ')+')':'undefined',[ 'm per unit ρ','m per rad','m per m'][i]].forEach(s=>{const td=document.createElement('td');td.textContent=s;tr.append(td);});return tr;}));
 for(const [id,i]of [['a01',0],['a02',1],['a12',2]])text(id,q.angles&&q.angles[i]!==null?fmt(q.angles[i],2)+'°':'undefined');
 text('speed',q.speed===null?'No finite height-curve speed is shown at this apex.':'Along the selected height curve, ds/dz = '+fmt(q.speed)+'. A constant axial pitch does not imply constant distance along the strand.');
 const key=[p.H,p.R0,p.p,p.N,p.profile].join('|');if(key!==shapeKey){shapeKey=key;sceneView?.build();}sceneView?.update(q);drawTop(q);drawSide(q);document.body.dataset.ready='true';
}
function frame(id,xDomain,yDomain,equal=false){const canvas=$(id),w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);canvas.width=w*dpr;canvas.height=h*dpr;const c=canvas.getContext('2d');c.scale(dpr,dpr);let left=45,right=w-20,top=20,bottom=h-35;if(equal){const dx=xDomain[1]-xDomain[0],dy=yDomain[1]-yDomain[0],scale=Math.min((right-left)/dx,(bottom-top)/dy),pw=dx*scale,ph=dy*scale;left=45+(w-65-pw)/2;right=left+pw;top=20+(h-55-ph)/2;bottom=top+ph;}
 const x=scaleLinear().domain(xDomain).range([left,right]),y=scaleLinear().domain(yDomain).range([bottom,top]);canvas.dataset.xPixelsPerMetre=x(1)-x(0);canvas.dataset.yPixelsPerMetre=y(0)-y(1);c.font='11px system-ui';c.fillStyle='#526c67';c.lineWidth=1;
 for(const v of x.ticks(Math.max(2,Math.floor((right-left)/50)))){c.strokeStyle='#e0e8e4';c.beginPath();c.moveTo(x(v),top);c.lineTo(x(v),bottom);c.stroke();c.textAlign='center';c.fillText(fmt(v,2),x(v),bottom+17);}
 for(const v of y.ticks(Math.max(2,Math.floor((bottom-top)/45)))){c.strokeStyle='#e0e8e4';c.beginPath();c.moveTo(left,y(v));c.lineTo(right,y(v));c.stroke();c.textAlign='right';c.fillText(fmt(v,2),left-6,y(v)+4);}return{c,x,y,w,h,left,right,top,bottom};}
function poly(g,points,color,width=2,dash=[]){const{c,x,y}=g;c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);c.beginPath();line().x(p=>x(p[0])).y(p=>y(p[1])).context(c)(points);c.stroke();c.setLineDash([]);}
function circle(g,r,color,dash=[]){poly(g,Array.from({length:181},(_,i)=>[r*Math.cos(i*M.TAU/180),r*Math.sin(i*M.TAU/180)]),color,1.8,dash);}
function dot(g,x,y,color){g.c.fillStyle=color;g.c.beginPath();g.c.arc(g.x(x),g.y(y),5,0,M.TAU);g.c.fill();}
function drawTop(q){const limit=p.R0*1.65,g=frame('top',[-limit,limit],[-limit,limit],true);topScales=g;circle(g,q.R,colors.green);circle(g,q.r,colors.red,[4,4]);poly(g,[[-limit,0],[limit,0]],'#9baba5',1);poly(g,[[0,-limit],[0,limit]],'#9baba5',1);
 if(q.r>0){const reach=Math.max(q.R,q.r);poly(g,[[0,0],[reach*Math.cos(q.psi),reach*Math.sin(q.psi)]],colors.green,2.5);poly(g,[[0,0],[q.x,q.y]],colors.red,2.5);
  const relative=M.wrap(p.theta);poly(g,Array.from({length:81},(_,i)=>{const a=q.psi+relative*i/80;return[reach*.5*Math.cos(a),reach*.5*Math.sin(a)];}),colors.blue,2);
 }dot(g,q.x,q.y,colors.red);g.c.fillStyle='#263c3c';g.c.textAlign='left';g.c.fillText('x',g.right+6,g.y(0)+4);g.c.fillText('y',g.x(0)+6,g.top+5);}
function drawSide(q){const g=frame('side',[0,p.R0*1.65],[0,p.H],true),points=Array.from({length:121},(_,i)=>[M.radius(p,i/120),p.H*i/120]);sideScales=g;poly(g,points,colors.green,2.5);poly(g,points.map(([r,z])=>[r*p.rho,z]),colors.red,2.5);poly(g,[[.3*p.R0,0],[.3*p.R0,p.H]],colors.muted,1.5,[5,4]);poly(g,[[0,q.z],[q.R,q.z]],colors.gold,2);dot(g,q.r,q.z,colors.red);g.c.fillStyle='#263c3c';g.c.textAlign='right';g.c.fillText('r (m)',g.right,g.h-3);g.c.textAlign='left';g.c.fillText('z (m)',g.left+4,12);}
function inverseMessage(v){const deg=x=>x===null?'undefined':fmt(x/M.DEG,3)+'°';return 'ρ = '+fmt(v.rho)+', θ = '+deg(v.theta)+', z = '+fmt(v.z)+' m; φ = '+deg(v.phi)+'. '+({apex:'Apex: all radial and angular labels collapse.',axis:'Axis: angular label is not unique.','no-chart':'No finite coordinate at this height: R = 0 but r > 0.',inside:'Inside the envelope.',boundary:'On the envelope.',outside:'Outside the envelope.'})[v.status];}
function resetInverse(){const q=M.point(p);$('ix').value=Number(q.x.toFixed(7));$('iy').value=Number(q.y.toFixed(7));$('iz').value=Number(q.z.toFixed(7));text('inverse-result','Enter a point to recover its tree coordinates.');}
$('inverse-form').onsubmit=e=>{e.preventDefault();stop();try{const a=['ix','iy','iz'].map(id=>{if(!$(id).value.trim())throw new Error('Enter all three Cartesian coordinates.');return Number($(id).value);}),v=M.inverse(p,...a);let note='';if(v.rho!==null&&v.rho<=1.5){p={...p,u:v.u,rho:v.rho,theta:v.theta??p.theta};display();}else if(v.status==='apex'){p={...p,u:1};display();}else if(v.rho!==null)note=' Beyond the editable radial range; probe unchanged.';text('inverse-result',inverseMessage(v)+note);}catch(e){text('inverse-result',e.message);}};
function fromTop(x,y){const q=M.point(p);if(q.R===0)return;const rho=Math.min(1.5,Math.hypot(x,y)/q.R);update(v=>{v.rho=rho;if(rho>0)v.theta=M.wrap(Math.atan2(y,x)-q.psi);});}
function pick(id,e){const box=$(id).getBoundingClientRect(),g=id==='top'?topScales:sideScales;if(!g)return;if(id==='top')fromTop(g.x.invert(e.clientX-box.left),g.y.invert(e.clientY-box.top));else{const u=Math.max(0,Math.min(1,g.y.invert(e.clientY-box.top)/p.H)),R=M.radius(p,u);update(v=>{v.u=u;if(R>0)v.rho=Math.max(0,Math.min(1.5,g.x.invert(e.clientX-box.left)/R));});}}
for(const id of ['top','side']){let dragging=false;$(id).onpointerdown=e=>{dragging=true;$(id).setPointerCapture(e.pointerId);pick(id,e);};$(id).onpointermove=e=>{if(dragging)pick(id,e);};$(id).onpointerup=$(id).onpointercancel=$(id).onlostpointercapture=()=>dragging=false;$(id).onkeydown=e=>{const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,-1],ArrowUp:[0,1]}[e.key];if(!delta)return;e.preventDefault();if(id==='top'){const q=M.point(p);fromTop(q.x+delta[0]*p.R0*.02,q.y+delta[1]*p.R0*.02);}else update(q=>{q.rho=Math.max(0,Math.min(1.5,q.rho+delta[0]*.025));q.u=Math.max(0,Math.min(1,q.u+delta[1]*.01));});};}
function advance(ds){const kind=$('curve').value,key=kind==='height'?'u':kind==='theta'?'theta':'rho',hi=key==='theta'?M.TAU:1;p={...p,[key]:Math.max(0,Math.min(hi,p[key]+ds*hi))};display();return p[key]>=hi;}
$('play').onclick=()=>{if(running){stop();return;}const kind=$('curve').value,key=kind==='height'?'u':kind==='theta'?'theta':'rho';if(p[key]>=(key==='theta'?M.TAU:1))p={...p,[key]:0};mode='curves';setMode('curves');running=true;lastTime=performance.now();$('play').innerHTML='<i data-lucide="pause"></i>';$('play').title='Pause coordinate trace';$('play').setAttribute('aria-label','Pause coordinate trace');icons();};
for(const[id,sign]of [['back',-1],['forward',1]])$(id).onclick=()=>{stop();advance(sign*.025);};
function animate(now){if(running){if(now-lastTime>70){const dt=Math.min(now-lastTime,180);lastTime=now;if(advance(dt/10000))stop();}}sceneView?.render();requestAnimationFrame(animate);}

function makeScene(){
 const host=$('scene'),renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.setClearColor('#f7faf8');renderer.domElement.setAttribute('role','img');renderer.domElement.setAttribute('aria-label','Three-dimensional Christmas tree envelope, coordinate grid, selected ornament and coordinate curves');host.prepend(renderer.domElement);
 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-2,2,2,-2,.01,100),orbit=new OrbitControls(camera,renderer.domElement);orbit.enableDamping=true;orbit.enablePan=false;orbit.minZoom=.6;orbit.maxZoom=3;orbit.maxPolarAngle=Math.PI*.95;
 scene.add(new THREE.HemisphereLight('#ffffff','#789c85',2));const sun=new THREE.DirectionalLight('#ffffff',3);sun.position.set(3,5,4);scene.add(sun);
 const fixed=new THREE.Group(),dynamic=new THREE.Group();scene.add(fixed,dynamic);let dirty=true,fitKey='';
 function clear(group){for(const child of [...group.children]){group.remove(child);child.traverse(o=>{o.geometry?.dispose();if(o.material){for(const m of Array.isArray(o.material)?o.material:[o.material]){m.map?.dispose();m.dispose();}}});}}
 const v=q=>new THREE.Vector3(q.x,q.z,-q.y),S=()=>Math.max(p.H,2*p.R0);
 function stroke(points,color,radius,group=dynamic,depth=true){const vectors=points.map(v);if(vectors.length<2||vectors.every(a=>a.distanceToSquared(vectors[0])<1e-20))return;const object=radius?new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(vectors,false,'centripetal'),Math.max(64,vectors.length-1),radius,6,false),new THREE.MeshStandardMaterial({color,roughness:.65})):new THREE.Line(new THREE.BufferGeometry().setFromPoints(vectors),new THREE.LineBasicMaterial({color,transparent:true,opacity:.7,depthTest:depth}));group.add(object);return object;}
 function surface(kind,rho=p.rho){const verts=[],indices=[],nz=kind==='height'?1:64,nt=kind==='theta'?1:64;for(let iz=0;iz<=nz;iz++)for(let it=0;it<=nt;it++){const q=kind==='height'?M.point(p,it/nt,M.TAU*iz/nz,p.u):kind==='theta'?M.point(p,it/nt,p.theta,iz/nz):M.point(p,rho,M.TAU*it/nt,iz/nz);verts.push(q.x,q.z,-q.y);}for(let iz=0;iz<nz;iz++)for(let it=0;it<nt;it++){const a=iz*(nt+1)+it;indices.push(a,a+1,a+nt+1,a+1,a+nt+2,a+nt+1);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setIndex(indices);g.computeVertexNormals();return g;}
 function disc(q){const mesh=new THREE.Mesh(new THREE.CircleGeometry(q.R,80),new THREE.MeshBasicMaterial({color:colors.blue,side:THREE.DoubleSide,transparent:true,opacity:.15,depthWrite:false}));mesh.rotation.x=-Math.PI/2;mesh.position.y=q.z;dynamic.add(mesh);}
 function label(s,pos){const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const c=canvas.getContext('2d');c.fillStyle='#304f44';c.font='30px Arial';c.textAlign='center';c.fillText(s,32,43);const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(canvas),depthTest:false}));sprite.scale.set(S()*.12,S()*.12,1);sprite.position.copy(pos);fixed.add(sprite);}
 function reset(){const s=S();camera.position.set(s*1.4,p.H*.45+s*.8,s*1.8);orbit.target.set(0,p.H*.45,0);camera.zoom=1;orbit.update();orbit.saveState();resize();dirty=true;}
 function resize(){const w=host.clientWidth,h=host.clientHeight,aspect=w/h;let hx=Math.max(p.R0*2.1,p.H*.45),hy=Math.max(p.H*(p.profile==='cylinder'?.78:.68)+p.R0*.2,p.R0*1.6);if(aspect>hx/hy)hx=hy*aspect;else hy=hx/aspect;Object.assign(camera,{left:-hx,right:hx,top:hy,bottom:-hy});camera.updateProjectionMatrix();renderer.setSize(w,h,false);dirty=true;}
 function build(){clear(fixed);const s=S();const axisPoint=(x,y,z)=>({x,y,z});stroke([axisPoint(-p.R0*1.6,0,0),axisPoint(p.R0*1.6,0,0)],'#80978b',null,fixed);stroke([axisPoint(0,-p.R0*1.6,0),axisPoint(0,p.R0*1.6,0)],'#80978b',null,fixed);stroke([axisPoint(0,0,0),axisPoint(0,0,p.H*1.08)],'#536d60',null,fixed);label('x',new THREE.Vector3(p.R0*1.7,0,0));label('y',new THREE.Vector3(0,0,-p.R0*1.7));label('z',new THREE.Vector3(0,p.H*1.12,0));
  if($('envelope').checked){const saved=p;p={...p,N:0};const mesh=new THREE.Mesh(surface('rho',1),new THREE.MeshStandardMaterial({color:'#47936a',side:THREE.DoubleSide,transparent:true,opacity:.17,depthWrite:false,roughness:.9}));p=saved;fixed.add(mesh);}
  if($('grid').checked){for(let i=0;i<=8;i++)stroke(M.coordinateCurve({...p,rho:1,u:i/8},'theta',97),colors.green,null,fixed);for(let i=0;i<6;i++)stroke(M.coordinateCurve({...p,rho:1,theta:i*M.TAU/6},'height',161),colors.green,null,fixed);}
  if($('strand').checked)stroke(M.coordinateCurve({...p,rho:1,theta:0},'height',301),colors.gold,s*.004,fixed);
  if($('bulbs').checked){for(let i=0;i<=24;i++){const q=M.point(p,1,0,i/24),ball=new THREE.Mesh(new THREE.SphereGeometry(s*.012,12,8),new THREE.MeshStandardMaterial({color:i%2?colors.red:'#d5a52b',roughness:.4}));ball.position.copy(v(q));fixed.add(ball);}}
  const fit=[p.H,p.R0].join('|');if(fit!==fitKey){fitKey=fit;reset();}else resize();dirty=true;
 }
 function update(q){clear(dynamic);const s=S();if($('surface').value==='height')disc(q);else if($('surface').value!=='none'){const mesh=new THREE.Mesh(surface($('surface').value),new THREE.MeshBasicMaterial({color:$('surface').value==='rho'?colors.purple:colors.red,transparent:true,opacity:.18,side:THREE.DoubleSide,depthWrite:false}));dynamic.add(mesh);}
  const ornament=new THREE.Mesh(new THREE.SphereGeometry(s*.022,24,16),new THREE.MeshStandardMaterial({color:colors.red,roughness:.27,metalness:.15}));ornament.position.copy(v(q));dynamic.add(ornament);
  stroke([{x:0,y:0,z:q.z},q],colors.red,s*.0025);
  if(mode==='curves')stroke(M.coordinateCurve(p,$('curve').value,241),colors.blue,s*.0045);
  if(mode==='basis'&&q.basis){q.basis.forEach((a,i)=>{const dir=new THREE.Vector3(a[0],a[2],-a[1]);if(dir.length()===0)return;const arrow=new THREE.ArrowHelper(dir.normalize(),v(q),s*.19,[colors.red,colors.blue,colors.gold][i],s*.035,s*.022);for(const m of [arrow.line.material,arrow.cone.material])m.depthTest=false;arrow.line.renderOrder=arrow.cone.renderOrder=20;dynamic.add(arrow);});}dirty=true;
 }
 const observer=new ResizeObserver(resize);observer.observe(host);reset();return{build,update,reset,render(){const moving=orbit.update();if(dirty||moving){renderer.render(scene,camera);dirty=false;}}};
}
try{sceneView=makeScene();}catch(e){text('webgl-error','The 3D view needs WebGL 2. The linked 2D views, conversion and calculations remain available.');$('webgl-error').hidden=false;}
// Geometry visibility affects the static groups, not just the point marker.
for(const id of ['envelope','grid','strand','bulbs'])$(id).onchange=()=>{stop();shapeKey='';display();};
let resizeTimer;new ResizeObserver(()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{const q=M.geometry(p);drawTop(q);drawSide(q);},80);}).observe($('top'));
icons();display();resetInverse();requestAnimationFrame(animate);
