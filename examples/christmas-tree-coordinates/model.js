export const TAU=2*Math.PI,DEG=Math.PI/180;
export const PRESETS={cone:'Untwisted cone',ornament:'Article: ornament',inverse:'Article: inverse mapping',lights:'Article: three-turn lights',power:'Power-law taper',rounded:'Broad upper profile',cylinder:'Cylindrical limit',twisted:'Twisted cylinder',reversed:'Reverse winding',axis:'On the axis',apex:'At the apex',outside:'Outside the envelope'};
export function preset(id='lights'){
 if(!Object.hasOwn(PRESETS,id))throw new RangeError('Unknown preset.');
 const p={id,H:2,R0:.8,p:1,N:2,rho:.65,theta:30*DEG,u:.45,profile:'power'};
 if(id==='cone')p.N=0;
 if(id==='ornament')Object.assign(p,{N:1/3,rho:.75,theta:30*DEG,u:.25});
 if(id==='inverse')Object.assign(p,{N:1/3,rho:.5,theta:210*DEG,u:.5});
 if(id==='lights')Object.assign(p,{H:2.4,R0:.9,N:3,rho:1,theta:0,u:.5});
 if(id==='power')p.p=2;
 if(id==='rounded')p.p=.6;
 if(id==='cylinder')Object.assign(p,{profile:'cylinder',N:0});
 if(id==='twisted')p.profile='cylinder';
 if(id==='reversed')p.N=-3;
 if(id==='axis')p.rho=0;
 if(id==='apex')Object.assign(p,{p:.6,u:1});
 if(id==='outside')p.rho=1.25;
 return parameters(p);
}
export function parameters(raw){
 const p={...raw};
 for(const [key,lo,hi]of [['H',.5,4],['R0',.2,1.5],['p',.5,3],['N',-5,5],['rho',0,1.5],['theta',-100*TAU,100*TAU],['u',0,1]])if(!Number.isFinite(p[key])||p[key]<lo||p[key]>hi)throw new RangeError(key+' must be between '+lo+' and '+hi+'.');
 if(!['power','cylinder'].includes(p.profile))throw new RangeError('Unknown profile.');
 return p;
}
export const wrap=a=>((a%TAU)+TAU)%TAU;
export function radius(p,u=p.u){return p.profile==='cylinder'?p.R0:p.R0*(1-u)**p.p;}
export function slope(p,u=p.u){if(p.profile==='cylinder')return 0;if(u===1&&p.p<1)return null;return -p.p*p.R0/p.H*(1-u)**(p.p-1);}
export function point(p,rho=p.rho,theta=p.theta,u=p.u){const R=radius(p,u),r=rho*R,psi=TAU*p.N*u,phi=theta+psi;return{x:r*Math.cos(phi),y:r*Math.sin(phi),z:p.H*u,R,r,psi,phi,rho,theta,u};}
export const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function geometry(p){
 const q=point(p),Rp=slope(p),J=p.rho*q.R*q.R,volume=Math.PI*p.R0**2*p.H/(p.profile==='cylinder'?1:2*p.p+1),pitch=p.N===0?null:p.H/Math.abs(p.N),status=q.R===0?'apex':p.rho===0?'axis':p.rho>1+1e-12?'outside':Math.abs(p.rho-1)<1e-12?'boundary':'inside';
 if(q.R===0)return{...q,Rp,J,volume,pitch,status,basis:null,metric:null,angles:null,speed:null};
 const er=[Math.cos(q.phi),Math.sin(q.phi),0],ep=[-Math.sin(q.phi),Math.cos(q.phi),0],twist=TAU*p.N/p.H;
 const basis=[er.map(v=>q.R*v),ep.map(v=>q.r*v),er.map((v,i)=>p.rho*Rp*v+q.r*twist*ep[i]+(i===2?1:0))];
 const metric=basis.map(a=>basis.map(b=>dot(a,b)));
 const angle=(i,j)=>{const denom=Math.sqrt(metric[i][i]*metric[j][j]);return denom===0?null:Math.acos(Math.max(-1,Math.min(1,metric[i][j]/denom)))/DEG;};
 return{...q,Rp,J,volume,pitch,status,basis,metric,angles:[angle(0,1),angle(0,2),angle(1,2)],speed:Math.sqrt(metric[2][2])};
}
export function inverse(p,x,y,z){
 if(![x,y,z].every(Number.isFinite))throw new RangeError('Cartesian coordinates must be finite.');
 if(z<0||z>p.H)throw new RangeError('Height must lie between 0 and H.');
 const u=z/p.H,R=radius(p,u),r=Math.hypot(x,y),psi=TAU*p.N*u;
 if(!Number.isFinite(r))throw new RangeError('Physical radius exceeds the numerical range.');
 if(R===0)return{u,z,r,R,psi,rho:null,phi:null,theta:null,status:r===0?'apex':'no-chart'};
 const rho=r/R,phi=r===0?null:wrap(Math.atan2(y,x)),theta=phi===null?null:wrap(phi-psi);
 if(!Number.isFinite(rho))throw new RangeError('Radial label exceeds the numerical range.');
 return{u,z,r,R,psi,rho,phi,theta,status:r===0?'axis':rho>1+1e-12?'outside':Math.abs(rho-1)<1e-12?'boundary':'inside'};
}
export function coordinateCurve(p,kind,count=241){
 if(!['rho','theta','height'].includes(kind)||count<2)throw new RangeError('Unknown curve.');
 return Array.from({length:count},(_,i)=>{const s=i/(count-1);return kind==='rho'?point(p,s,p.theta,p.u):kind==='theta'?point(p,p.rho,TAU*s,p.u):point(p,p.rho,p.theta,s);});
}
export function csv(p){const header='u,rho,theta_rad,x_m,y_m,z_m,R_m,r_m,psi_rad,phi_unwrapped_rad,J_m2,status',rows=[header];for(let i=0;i<=120;i++){const q=geometry({...p,u:i/120});rows.push([q.u,p.rho,p.theta,q.x,q.y,q.z,q.R,q.r,q.psi,q.phi,q.J,q.status].join(','));}return rows.join('\n')+'\n';}
