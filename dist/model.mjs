/** ApexLab: deterministic educational quasi-steady-state lap simulation, in SI units. */
export const MODEL_VERSION = '1.0.0';
const PI = Math.PI, G = 9.80665, RHO = 1.20, STEP = 10;
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
const hypot = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const lerp=(a,b,f)=>a+(b-a)*f;
export const COMPOUNDS = Object.freeze({
  soft:{mu:1.78,wear:0.010,temp:95}, medium:{mu:1.68,wear:0.005,temp:92},
  hard:{mu:1.59,wear:0.0028,temp:88}, intermediate:{mu:1.36,wear:0.009,temp:75},
  wet:{mu:1.22,wear:0.012,temp:68}
});
export const DEFAULT=Object.freeze({frontWing:5.5,rearWing:5.5,rideHeight:40,brakeBias:56,pressure:23,stiffness:5,fuel:32,compound:'medium',tyreAge:3,temperature:35,wetness:0,power:100,aeroMode:'standard'});
export const RANGES=Object.freeze({
 frontWing:[1,10,0.5],rearWing:[1,10,0.5],rideHeight:[28,65,1],brakeBias:[50,62,0.5],pressure:[20,27,0.5],stiffness:[1,10,0.5],fuel:[5,105,1],tyreAge:[0,35,1],temperature:[10,55,1],wetness:[0,1,0.05],power:[75,105,1]
});
export const CIRCUITS = Object.freeze({
 velocity:{name:'Velocity Park',type:'High-speed',length:5793,points:[[84,215],[65,77],[192,57],[290,82],[366,58],[453,70],[471,166],[399,196],[419,259],[348,323],[236,309],[161,262],[88,287]]},
 apex:{name:'Apex International',type:'Balanced technical',length:5412,points:[[75,247],[43,141],[94,65],[202,82],[248,44],[381,65],[421,124],[370,170],[457,237],[417,304],[304,272],[271,344],[167,321],[148,250]]},
 harbour:{name:'Harbour Circuit',type:'Street / stop-start',length:4250,points:[[66,298],[66,121],[123,75],[169,118],[174,200],[240,200],[244,46],[319,49],[358,110],[319,173],[344,214],[461,215],[462,300],[303,301],[275,254],[220,302]]}
});
export function sanitize(setup={}) {
 const out={...DEFAULT};
 for(const [key,[lo,hi]] of Object.entries(RANGES)){
   const val=setup[key]; if(val!==undefined){if(typeof val!=='number'||!Number.isFinite(val))throw new Error('Invalid '+key);out[key]=clamp(val,lo,hi);}
 }
 for(const key of ['compound','aeroMode']) if(setup[key]!==undefined)out[key]=setup[key];
 if(!Object.hasOwn(COMPOUNDS,out.compound))throw new Error('Invalid compound');
 if(!['standard','low-drag'].includes(out.aeroMode))throw new Error('Invalid aero mode');
 return out;
}
const trackCache=new Map();
function catmull(p0,p1,p2,p3,t){return {x:0.5*((2*p1[0])+(-p0[0]+p2[0])*t+(2*p0[0]-5*p1[0]+4*p2[0]-p3[0])*t*t+(-p0[0]+3*p1[0]-3*p2[0]+p3[0])*t*t*t),y:0.5*((2*p1[1])+(-p0[1]+p2[1])*t+(2*p0[1]-5*p1[1]+4*p2[1]-p3[1])*t*t+(-p0[1]+3*p1[1]-3*p2[1]+p3[1])*t*t*t)}}
export function trackGeometry(id){
 if(trackCache.has(id))return trackCache.get(id);
 const c=CIRCUITS[id]; if(!c)throw new Error('Invalid circuit');
 const v=c.points,n=v.length,raw=[];
 for(let i=0;i<n;i++)for(let j=0;j<60;j++)raw.push(catmull(v[(i-1+n)%n],v[i],v[(i+1)%n],v[(i+2)%n],j/60));
 raw.push(raw[0]);const cum=[0];for(let i=1;i<raw.length;i++)cum.push(cum[i-1]+hypot(raw[i],raw[i-1]));
 const total=cum.at(-1),count=Math.round(c.length/STEP),ds=c.length/count,pxScale=c.length/total,pts=[];let j=1;
 for(let i=0;i<count;i++){const d=total*i/count;while(cum[j]<d)j++;const a=raw[j-1],b=raw[j],f=(d-cum[j-1])/(cum[j]-cum[j-1]);pts.push({x:lerp(a.x,b.x,f),y:lerp(a.y,b.y,f)});}
 const curvature=pts.map((p,i)=>{const a=pts[(i-2+count)%count],b=pts[(i+2)%count];const A=hypot(a,p)*pxScale,B=hypot(p,b)*pxScale,C=hypot(a,b)*pxScale;const cross=Math.abs((p.x-a.x)*(b.y-p.y)-(p.y-a.y)*(b.x-p.x))*pxScale**2;return A*B*C>0?clamp(2*cross/(A*B*C),0,0.042):0});
 const curves=curvature.map((k,i)=>(curvature[(i-1+count)%count]+2*k+curvature[(i+1)%count])/4);
 const model={...c,id,ds,pts,curves,count};trackCache.set(id,model);return model;
}
function carAt(s,v,k){
 const mass=800+s.fuel, q=0.5*RHO*v*v;
 // Effective area coefficients, chosen for representative open-wheel scale, not measured F1 data.
 const rideFactor=clamp(1-0.00125*(s.rideHeight-39)**2,0.55,1);
 const dfArea=(2.78+0.155*s.frontWing+0.23*s.rearWing)*rideFactor;
 const dragArea=0.99+0.045*s.frontWing+0.060*s.rearWing+(1-rideFactor)*0.15;
 const straight=k<0.0022 && s.aeroMode==='low-drag';
 const frontShare=(0.9+0.155*s.frontWing)/(2.78+0.155*s.frontWing+0.23*s.rearWing);
 const balanceFactor=clamp(1-2.8*(frontShare-0.39)**2,0.83,1);
 const downforce=q*dfArea*(straight?0.83:1);
 const drag=q*dragArea*(straight?0.73:1);
 const compound=COMPOUNDS[s.compound],rain=s.wetness;
 const wetPenalty=['wet','intermediate'].includes(s.compound)?(s.compound==='wet'?lerp(0.69,1,rain):clamp(1-Math.abs(rain-0.45)*0.4,0.74,1)):1-0.66*rain;
 const idealTrack=compound.temp-56;
 const tempFactor=clamp(1-0.00022*(s.temperature-idealTrack)**2,0.74,1);
 const wear=clamp(1-compound.wear*s.tyreAge*(1+Math.max(0,s.temperature-38)/60),0.58,1);
 const mech=clamp(1-0.004*(s.stiffness-(rain>0.25?3.5:5.5))**2,0.85,1);
 const pressure=clamp(1-0.006*(s.pressure-23.0)**2,0.83,1);
 const mu=compound.mu*tempFactor*wear*wetPenalty*balanceFactor*mech*pressure;
 // Simple tyre-load sensitivity discourages unlimited lateral adhesion.
 const loadSensitivity=1/(1+0.10*downforce/(mass*G));
 const grip=mu*(mass*G+downforce)*loadSensitivity;
 const roll=0.016*(mass*G+downforce),power=645000*s.power/100;
 const brakeFactor=clamp(1-0.010*(s.brakeBias-(rain>0.25?54.5:56))**2,0.72,1);
 return {mass,downforce,drag,grip,roll,power,brakeFactor,mu,frontShare,wear};
}
function topLimit(s,k){
 let lo=4,hi=108;
 for(let i=0;i<24;i++){
   const v=(lo+hi)/2,c=carAt(s,v,k);
   if(c.mass*v*v*k<=0.97*c.grip && c.power/Math.max(v,8)>=c.drag+c.roll)lo=v;else hi=v;
 }
 return lo;
}
function limits(s,v,k){
 const c=carAt(s,v,k),lat=c.mass*v*v*k;
 // Friction ellipse: only unused lateral capacity is available for acceleration/braking.
 const remain=Math.sqrt(Math.max(0,1-Math.min(1,(lat/Math.max(1,c.grip))**2)));
 const traction=0.70*c.grip*remain, braking=c.grip*remain*c.brakeFactor;
 return {accel:Math.max(0,Math.min(c.power/Math.max(v,9),traction)-c.drag-c.roll)/c.mass,
  brake:Math.max(0.15,(braking+c.drag+c.roll)/c.mass),car:c,lat};
}
export function simulate(circuit,inputs={}){
 const s=sanitize(inputs),t=trackGeometry(circuit),{count:n,ds,curves}=t;
 const speed=curves.map(k=>topLimit(s,k)),limit=speed.slice();let passes=0;
 // Repeated closed-loop forward/backward feasible-speed passes; no artificial standing start.
 for(let pass=0;pass<48;pass++){
   let change=0;
   for(let i=0;i<n;i++){const j=(i+1)%n,v=Math.sqrt(Math.max(0,speed[i]**2+2*limits(s,speed[i],curves[i]).accel*ds));const old=speed[j];speed[j]=Math.min(old,v,limit[j]);change=Math.max(change,old-speed[j]);}
   for(let i=n-1;i>=0;i--){const j=(i+1)%n,v=Math.sqrt(Math.max(0,speed[j]**2+2*limits(s,speed[j],curves[j]).brake*ds));const old=speed[i];speed[i]=Math.min(old,v,limit[i]);change=Math.max(change,old-speed[i]);}
   passes=pass+1;if(change<0.0005)break;
 }
 let elapsed=0,peak=0,maxDown=0,maxLat=0,energy=0;const sectors=[0,0,0],points=[];
 for(let i=0;i<n;i++){
   const v=speed[i],next=speed[(i+1)%n],dt=2*ds/(v+next),acc=(next**2-v**2)/(2*ds),k=curves[i],c=carAt(s,v,k),sec=Math.min(2,Math.floor(i*3/n));
   const util=clamp(c.mass*v*v*k/c.grip,0,1.5),lim=limits(s,v,k);
   const throttle=acc>0?clamp(acc/Math.max(0.1,lim.accel),0,1):0;
   const brake=acc<0?clamp(-acc/Math.max(0.2,lim.brake),0,1):0;
   points.push({i,distance:i*ds,time:elapsed,speed:v*3.6,throttle,brake,lateralG:v*v*k/G,longitudinalG:acc/G,downforce:c.downforce,drag:c.drag,util,curvature:k,sector:sec+1,x:t.pts[i].x,y:t.pts[i].y});
   elapsed+=dt;sectors[sec]+=dt;peak=Math.max(peak,v*3.6);maxDown=Math.max(maxDown,c.downforce);maxLat=Math.max(maxLat,v*v*k/G);
   energy+=(c.drag+c.roll)*ds;
 }
 const avg=t.length/elapsed*3.6, p=carAt(s,300/3.6,0);
 return {version:MODEL_VERSION,circuit,setup:s,lapTime:elapsed,sectors,topSpeed:peak,avgSpeed:avg,maxDownforce:maxDown,maxLateralG:maxLat,dragEnergyMJ:energy/1e6,aero:{downforce300:p.downforce,drag300:p.drag,frontBalance:p.frontShare*100,tyreLife:p.wear*100},passes,points};
}
export function compare(baseline,candidate){
 if(baseline.circuit!==candidate.circuit)throw new Error('Compare runs on same circuit');
 return {lapDelta:candidate.lapTime-baseline.lapTime,sectorDeltas:candidate.sectors.map((s,i)=>s-baseline.sectors[i]),topSpeedDelta:candidate.topSpeed-baseline.topSpeed,downforceDelta:candidate.aero.downforce300-baseline.aero.downforce300,dragDelta:candidate.aero.drag300-baseline.aero.drag300};
}
export function sweep(circuit,setup){
 const s=sanitize(setup),list=[];
 for(const front of [2,4,6,8,10])for(const rear of [2,4,6,8,10]){
   const r=simulate(circuit,{...s,frontWing:front,rearWing:rear});
   list.push({frontWing:front,rearWing:rear,lapTime:r.lapTime,topSpeed:r.topSpeed,downforce:r.aero.downforce300,drag:r.aero.drag300});
 }
 return list.sort((a,b)=>a.lapTime-b.lapTime);
}
export const PRESETS=Object.freeze({
 balanced:{...DEFAULT},lowDrag:{...DEFAULT,frontWing:3,rearWing:2.5,rideHeight:39,aeroMode:'low-drag'},
 highDownforce:{...DEFAULT,frontWing:8.5,rearWing:9,rideHeight:39,stiffness:6},
 qualifying:{...DEFAULT,compound:'soft',tyreAge:0,fuel:7,power:105},
 wet:{...DEFAULT,compound:'wet',wetness:0.88,temperature:22,stiffness:3.5,brakeBias:54.5,rideHeight:47}
});
export function pointAtTime(run,time){const p=run.points;let lo=0,hi=p.length-1;while(lo<hi){const m=Math.ceil((lo+hi)/2);if(p[m].time<=time)lo=m;else hi=m-1;}return p[lo];}
export function formatLap(t){const ms=Math.round(t*1000),min=Math.floor(ms/60000),sec=Math.floor(ms/1000)%60;return min+':'+String(sec).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0')}
export function csv(run){return ['distance_m,time_s,speed_kmh,throttle_pct,brake_pct,lateral_g,longitudinal_g,downforce_n,drag_n,sector',...run.points.map(p=>[p.distance,p.time,p.speed,p.throttle*100,p.brake*100,p.lateralG,p.longitudinalG,p.downforce,p.drag,p.sector].map(v=>v.toFixed(3)).join(','))].join('\n')}
