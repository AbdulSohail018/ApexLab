import * as THREE from './vendor/three.module.js';
/** Original, illustrative geometry. No manufacturer CAD. */
export function createCarView(host){
 let renderer;
 try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});}catch{return null}
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2)); renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 renderer.setClearColor(0x101b29,0);renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.domElement.setAttribute('aria-hidden','true');host.prepend(renderer.domElement);host.querySelector('.studio-fallback')?.remove();
 const scene=new THREE.Scene();const camera=new THREE.PerspectiveCamera(39,1,.1,100);
 scene.add(new THREE.HemisphereLight(0xb9e7ff,0x1a2538,2.9));
 const key=new THREE.DirectionalLight(0xf8f2e7,3.1);key.position.set(5,9,4);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-6;key.shadow.camera.right=6;key.shadow.camera.top=7;key.shadow.camera.bottom=-7;scene.add(key);
 const rim=new THREE.DirectionalLight(0x43d7d7,2.5);rim.position.set(-4,3,-5);scene.add(rim);
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(40,40),new THREE.MeshStandardMaterial({color:0x18283a,roughness:.84}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;floor.position.y=-.03;scene.add(floor);
 const grid=new THREE.GridHelper(22,22,0x42616c,0x263a49);grid.position.y=.008;scene.add(grid);
 const car=new THREE.Group();scene.add(car); const body=new THREE.Group();car.add(body);
 const mat=(color,metalness=0,roughness=.4)=>new THREE.MeshStandardMaterial({color,metalness,roughness});
 const silver=mat(0xc4d0dc,.65,.25),dark=mat(0x121a22,.25,.42), teal=mat(0x08c9b0,.5,.23),carbon=mat(0x222a31,.2,.5),rubber=mat(0x111315,0,.85),rimMat=mat(0x484d55,.62,.28),yellow=mat(0xd8f76e,.2,.3),white=mat(0xf8f9f8,.2,.3);
 function mesh(g,m,x=0,y=0,z=0,parent=body){const p=new THREE.Mesh(g,m);p.position.set(x,y,z);p.castShadow=true;p.receiveShadow=true;parent.add(p);return p}
 const box=(w,h,d,m,x,y,z,p=body)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
 const ell=(w,h,d,m,x,y,z,p=body)=>{const q=mesh(new THREE.SphereGeometry(1,24,16),m,x,y,z,p);q.scale.set(w,h,d);return q};
 function rod(a,b,r,material=carbon){const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),dir=B.clone().sub(A);const q=mesh(new THREE.CylinderGeometry(r,r,dir.length(),8),material,0,0,0,car);q.position.copy(A.add(B).multiplyScalar(.5));q.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());return q;}
 // Floor, sculpted chassis, raised nose, rear engine cover, split sidepods.
 box(1.92,.1,3.72,carbon,0,.22,-.35);
 ell(.43,.36,1.66,silver,0,.48,.25);ell(.31,.21,1.27,silver,0,.41,1.20);
 ell(.45,.34,1.05,dark,0,.65,-.72);ell(.21,.33,1.04,silver,0,.82,-1.04);
 for(const side of [-1,1]){
   const pod=ell(.38,.28,.88,dark,side*.62,.49,-.4);pod.rotation.y=side*.13;
   const inlet=box(.12,.18,.37,carbon,side*.83,.52,.2);inlet.rotation.y=side*.13;
   const stripe=box(.055,.055,1.32,teal,side*.91,.53,-.25);stripe.rotation.y=side*.05;
   box(.07,.09,1.85,teal,side*.93,.26,-.3);
 }
 // Cockpit and driver, curved halo, air intake, antenna and mirrors.
 ell(.25,.15,.34,dark,0,.83,.13);ell(.14,.16,.14,yellow,0,.96,.12);ell(.13,.045,.09,carbon,0,.99,.215);
 const halo=mesh(new THREE.TorusGeometry(.29,.035,8,40,Math.PI*1.55),silver,0,1.0,.10);halo.rotation.x=-Math.PI/2;halo.rotation.z=.22;
 rod([0,.78,.55],[0,1.0,.38],.026,silver);
 ell(.19,.23,.18,carbon,0,1.00,-.48);ell(.09,.11,.1,teal,0,1.02,-.38);
 for(const s of [-1,1]){rod([s*.25,.70,.35],[s*.48,.76,.39],.022,carbon);box(.19,.09,.11,silver,s*.48,.76,.4)}
 rod([0,.74,1.05],[0,1.06,1.05],.014,carbon);box(.06,.022,.13,teal,0,.72,1.38);
 // Wheel assemblies and wishbone geometry.
 const wheels=[];
 for(const ax of [{z:1.57,w:.33},{z:-1.43,w:.39}])for(const side of [-1,1]){
   const x=side*1.05,y=.36;const wheel=new THREE.Group();wheel.position.set(x,y,ax.z);car.add(wheel);wheel.rotation.z=Math.PI/2;wheels.push(wheel);
   mesh(new THREE.CylinderGeometry(.37,.37,ax.w,48),rubber,0,0,0,wheel);
   for(const o of [-1,1]){
     mesh(new THREE.CylinderGeometry(.28,.28,.032,36),rimMat,0,o*(ax.w/2+.006),0,wheel);
     const ring=mesh(new THREE.TorusGeometry(.329,.014,8,40),teal,0,o*(ax.w/2+.021),0,wheel);ring.rotation.x=Math.PI/2;
     for(let i=0;i<6;i++){const spoke=box(.045,.022,.42,carbon,0,o*(ax.w/2+.024),0,wheel);spoke.rotation.y=i*Math.PI/3;}
   }
   for(const zOff of [-.28,.28]){rod([side*.35,.43,ax.z+zOff],[side*.91,.37,ax.z],.032);rod([side*.38,.60,ax.z+zOff],[side*.91,.49,ax.z],.028)}
 }
 // The flap angles update from actual control settings.
 const fw=new THREE.Group();fw.position.set(0,.20,2.23);body.add(fw);
 box(2.24,.075,.38,carbon,0,0,0,fw);box(1.94,.045,.15,silver,0,.075,-.12,fw);
 const fFlap=box(1.9,.045,.17,teal,0,.12,-.21,fw);
 for(const s of [-1,1])box(.07,.2,.38,dark,s*1.09,.10,0,fw);
 const rw=new THREE.Group();rw.position.set(0,.99,-2.07);body.add(rw);
 box(1.67,.07,.34,carbon,0,0,0,rw);const rFlap=box(1.54,.05,.21,teal,0,.10,-.04,rw);
 for(const side of [-1,1]){box(.065,.42,.41,silver,side*.83,-.10,0,rw);rod([side*.32,.36,-1.93],[side*.32,.96,-2.05],.035,carbon)}
 // Brake light, diffuser, camera pod.
 box(.1,.095,.035,mat(0xff3d45,.1,.3),0,.34,-2.1);box(.95,.09,.38,carbon,0,.25,-1.95);
 const dfFront=new THREE.ArrowHelper(new THREE.Vector3(0,-1,0),new THREE.Vector3(0,2.4,1.55),1.0,0x65e9ce,.20,.13);
 const dfRear=new THREE.ArrowHelper(new THREE.Vector3(0,-1,0),new THREE.Vector3(0,2.4,-1.38),1.0,0x65e9ce,.20,.13);
 const drag=new THREE.ArrowHelper(new THREE.Vector3(0,0,-1),new THREE.Vector3(0,1.36,-2.3),1,0xff926d,.20,.13);
 scene.add(dfFront,dfRear,drag);
 let yaw=-.67,pitch=.56,radius=7.3,ptr=null,setup=null,point=null;
 const target=new THREE.Vector3(0,.48,0);
 function render(){const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();camera.position.set(radius*Math.cos(pitch)*Math.sin(yaw),radius*Math.sin(pitch)+.48,radius*Math.cos(pitch)*Math.cos(yaw));camera.lookAt(target);renderer.render(scene,camera)}
 function estimate(s,p,balance){setup=s;point=p;body.position.y=(s.rideHeight-40)*.0022;fFlap.rotation.x=-(.05+s.frontWing*.034);rFlap.rotation.x=-(.06+s.rearWing*.038);const f=p.downforce*balance,r=p.downforce*(1-balance);dfFront.setLength(clamp(f/9000,.18,2.4),.19,.13);dfRear.setLength(clamp(r/9000,.18,2.4),.19,.13);drag.setLength(clamp(p.drag/3600,.18,1.9),.2,.13);wheels.forEach(w=>w.rotation.y=p.distance/0.37);render();}
 function clamp(v,a,b){return Math.min(b,Math.max(a,v))}
 renderer.domElement.addEventListener('pointerdown',e=>{ptr={x:e.clientX,y:e.clientY,id:e.pointerId};renderer.domElement.setPointerCapture(e.pointerId)});
 renderer.domElement.addEventListener('pointermove',e=>{if(!ptr)return;yaw-=(e.clientX-ptr.x)*.009;pitch=clamp(pitch+(e.clientY-ptr.y)*.008,.16,1.35);ptr.x=e.clientX;ptr.y=e.clientY;render()});
 renderer.domElement.addEventListener('pointerup',()=>ptr=null);renderer.domElement.addEventListener('pointercancel',()=>ptr=null);
 renderer.domElement.addEventListener('wheel',e=>{e.preventDefault();radius=clamp(radius+e.deltaY*.008,4.5,11);render()},{passive:false});
 new ResizeObserver(render).observe(host);render();
 return {update:estimate,reset(){yaw=-.67;pitch=.56;radius=7.3;render()}};
}
