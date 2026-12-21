import {createCarView} from './car3d.mjs';
import {DEFAULT, RANGES, CIRCUITS, COMPOUNDS, PRESETS, simulate, compare, sweep, trackGeometry, formatLap, pointAtTime, csv, sanitize} from './model.mjs';
const $=id=>document.getElementById(id), fmt=(x,n=1)=>Number(x).toFixed(n), signed=(x,n=2)=> (x>0?'+':'')+fmt(x,n);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const esc=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
let circuit='apex', setup={...DEFAULT}, referenceSetup={...DEFAULT}, candidate=simulate(circuit,setup), reference=simulate(circuit,referenceSetup), currentTime=0, playing=false,lastFrame=0, raf=0, server=false, activePreset='balanced', stored=[], telemetrySocket=null, sweepResults=[];
const carView=createCarView($('car3d'));
if(!carView){$('car3d').querySelector('.studio-fallback').textContent='WebGL is unavailable on this device; the garage schematic and all numerical telemetry remain available.';}
$('camera-reset').onclick=()=>carView?.reset();
const GROUPS=[
 ['Aerodynamic setup',[['frontWing','Front wing','/10'],['rearWing','Rear wing','/10'],['rideHeight','Ride height','mm'],['aeroMode','Straight-line aero mode','select',['standard','low-drag']]]],
 ['Mechanical setup',[['brakeBias','Front brake bias','%'],['pressure','Tyre pressure','psi'],['stiffness','Suspension stiffness','/10']]],
 ['Powertrain & tyres',[['power','Power / deployment','%'],['fuel','Start-of-lap fuel','kg'],['compound','Tyre compound','select',Object.keys(COMPOUNDS)],['tyreAge','Tyre age','laps']]],
 ['Track conditions',[['temperature','Track temperature','°C'],['wetness','Surface wetness','percent']]]
];
function writeNotice(text){$('notice').textContent=text}
function setValue(id,value){$(id).textContent=value}
function trend(el,val,lowerBetter=true){el.classList.remove('positive','negative','neutral');el.classList.add(Math.abs(val)<0.001?'neutral':(lowerBetter?val<0:val>0)?'positive':'negative')}
function displayVal(key,v,unit){return unit==='percent'?fmt(v*100,0)+'%':fmt(v,Number.isInteger(v)?0:1)+(unit.startsWith('/')?unit:' '+unit)}
function buildControls(){
 let html='';
 for(const [title,fields] of GROUPS){html+='<div class="group"><h3>'+title+'</h3>';
 for(const [k,label,unit,choices] of fields){if(unit==='select')html+='<div class="control"><label for="'+k+'">'+label+'</label><select id="'+k+'" data-key="'+k+'">'+choices.map(c=>'<option value="'+c+'">'+c.charAt(0).toUpperCase()+c.slice(1)+'</option>').join('')+'</select></div>';else{const [min,max,step]=RANGES[k];html+='<div class="control"><div class="row"><label for="'+k+'">'+label+'</label><output id="value-'+k+'" for="'+k+'"></output></div><input data-key="'+k+'" id="'+k+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'"></div>';}}
 html+='</div>';} $('settings').innerHTML=html;
 document.querySelectorAll('[data-key]').forEach(el=>el.addEventListener('input',()=>{const k=el.dataset.key;setup[k]=el.tagName==='SELECT'?el.value:Number(el.value);activePreset='';syncControls(); scheduleUpdate()}));
}
function syncControls(){for(const [_,fields] of GROUPS)for(const [k,label,u] of fields){$(k).value=setup[k];if(u!=='select')setValue('value-'+k,displayVal(k,setup[k],u));}
 document.querySelectorAll('[data-preset]').forEach(el=>{el.dataset.active=String(el.dataset.preset===activePreset);el.setAttribute('aria-pressed',String(el.dataset.preset===activePreset))})}
let queued=false;
function scheduleUpdate(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;recompute()})}
function stop(){playing=false;if(raf)cancelAnimationFrame(raf);raf=0;lastFrame=0;$('play').textContent='Play lap';$('studio-play').textContent='Play lap';if(telemetrySocket){telemetrySocket.close();telemetrySocket=null}}
function recompute(reset=true){stop();if(reset)currentTime=0;candidate=simulate(circuit,setup);reference=simulate(circuit,referenceSetup);sweepResults=[];$('sweep-result').className='empty';$('sweep-result').textContent='Run the sweep to compare trade-offs. A model optimum is not a real-team setup recommendation.';renderAll();}
function carSVG(){const f=setup.frontWing,rr=setup.rearWing,ride=setup.rideHeight;return '<svg viewBox="0 0 290 150" role="img" aria-label="Illustrative race car, showing adjustable front and rear wing"><defs><linearGradient id="body" x2="1" y2="1"><stop stop-color="#edf5ff"/><stop offset="1" stop-color="#738ea9"/></linearGradient><pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#293d52" stroke-width=".6"/></pattern></defs><rect width="290" height="150" fill="url(#grid)"/><path d="M145 15V137M44 76H246" stroke="#6e8ba2" opacity=".3" stroke-dasharray="3 4"/><g fill="#090e14" stroke="#6a8195"><rect x="91" y="26" width="28" height="36" rx="6"/><rect x="171" y="26" width="28" height="36" rx="6"/><rect x="87" y="93" width="35" height="40" rx="6"/><rect x="168" y="93" width="35" height="40" rx="6"/></g><path d="M145 20L154 48L169 74L160 106L156 128H134L130 106L121 74L136 48Z" fill="url(#body)" stroke="#98b1c6"/><path d="M126 52L115 71L124 97H166L175 71L164 52" fill="#44748a" stroke="#72e1cf" stroke-width="2"/><ellipse cx="145" cy="75" rx="10" ry="22" fill="#0a1520" stroke="#8fb3cb" stroke-width="2"/><path d="M145 40V53M145 97V121" stroke="#d7ff58" stroke-width="3"/><rect x="'+(145-(44+f*2.3))+'" y="18" width="'+(88+f*4.6)+'" height="'+(4+f*0.9)+'" rx="2" fill="#d7ff58" opacity=".9"/><rect x="'+(145-(41+rr*2.4))+'" y="126" width="'+(82+rr*4.8)+'" height="'+(5+rr*.65)+'" rx="2" fill="#d7ff58" opacity=".9"/><g font-family="monospace" font-size="10" fill="#c3d6e5"><text x="6" y="17">FRONT '+fmt(f,1)+'</text><text x="6" y="137">REAR '+fmt(rr,1)+'</text><text x="207" y="78">RH '+ride+' mm</text></g><g stroke="#c3d6e5" opacity=".6"><path d="M70 20H92M70 136H93M198 75H204"/></g></svg>'}
function renderTrack(){
 const t=trackGeometry(circuit), pts=t.pts, path='M'+pts.map(p=>p.x.toFixed(2)+' '+p.y.toFixed(2)).join('L')+'Z';
 let seg='';const n=t.count;
 for(let i=0;i<n;i+=3){const j=(i+3)%n,p=pts[i],q=pts[j],d=candidate.points[i].speed-reference.points[i].speed,color=d>1?'#8edc69':d< -1?'#fc867d':'#6d879b';seg+='<path d="M'+p.x+' '+p.y+'L'+q.x+' '+q.y+'" stroke="'+color+'" stroke-width="4.4" fill="none" stroke-linecap="round"/>'}
 const marks=[0,Math.floor(n/3),Math.floor(2*n/3)].map((i,k)=>({p:pts[i],n:k+1}));
 $('track-map').innerHTML='<svg viewBox="0 0 520 390" role="img" aria-label="Circuit map with lap playback markers"><defs><pattern id="map-grid" width="26" height="26" patternUnits="userSpaceOnUse"><path d="M26 0H0V26" fill="none" stroke="#263a4c" opacity=".45"/></pattern></defs><rect width="520" height="390" fill="url(#map-grid)"/><path d="'+path+'" fill="none" stroke="#354a5e" stroke-width="17" stroke-linejoin="round"/><path d="'+path+'" fill="none" stroke="#111f2c" stroke-width="12"/>'+seg+marks.map(m=>'<g><circle cx="'+m.p.x+'" cy="'+m.p.y+'" r="10" fill="#263c4c" stroke="#829eb6"/><text x="'+m.p.x+'" y="'+(m.p.y+3.8)+'" text-anchor="middle" fill="#fff" font-family="monospace" font-size="10">S'+m.n+'</text></g>').join('')+'<circle id="ghost-marker" r="7" fill="#a2bde0" stroke="#091019" stroke-width="2"/><circle id="car-marker" r="7.5" fill="#d7ff58" stroke="#091019" stroke-width="2"/><text x="20" y="372" fill="#a8bacb" font-size="12" font-family="monospace">'+esc(t.type.toUpperCase())+' / '+(t.length/1000).toFixed(3)+' KM</text><text x="500" y="372" text-anchor="end" fill="#a8bacb" font-family="monospace" font-size="11">GREEN + PACE / RED − PACE</text></svg>';
}
function renderMetrics(){
 const d=compare(reference,candidate),a=candidate.aero,ar=reference.aero;
 setValue('lap',formatLap(candidate.lapTime));setValue('delta',signed(d.lapDelta,3)+' s vs reference');trend($('delta'),d.lapDelta);
 setValue('top',fmt(candidate.topSpeed,0)+' km/h');setValue('top-diff',signed(d.topSpeedDelta,1)+' km/h vs ref');trend($('top-diff'),d.topSpeedDelta,false);
 setValue('g',fmt(candidate.maxLateralG,2)+' g');setValue('down',fmt(a.downforce300/1000,2)+' kN');setValue('down-diff',signed(d.downforceDelta/1000,2)+' kN vs ref');trend($('down-diff'),d.downforceDelta,false);
 setValue('aero-df',fmt(a.downforce300/1000,2)+' kN');setValue('aero-df-d',signed(d.downforceDelta/1000,2)+' kN vs ref');
 setValue('aero-drag',fmt(a.drag300/1000,2)+' kN');setValue('aero-drag-d',signed(d.dragDelta/1000,2)+' kN vs ref');
 setValue('aero-balance',fmt(a.frontBalance,1)+'%');setValue('aero-wear',fmt(a.tyreLife,0)+'%');
 const mx=Math.max(a.downforce300,ar.downforce300,a.drag300,ar.drag300)*1.12;
 $('aero-chart').innerHTML=[['Downforce',a.downforce300,ar.downforce300],['Drag',a.drag300,ar.drag300]].map(([label,v,r])=>'<div class="bar-label"><span>'+label+'</span><span>'+fmt(v/1000,2)+' kN</span></div><div class="bar"><i style="width:'+v/mx*100+'%"></i><b style="left:'+r/mx*100+'%" title="reference"></b></div>').join('');
 const benefit=d.lapDelta<-.025?'The candidate is quicker overall.':d.lapDelta>.025?'The candidate is slower overall.':'The candidate matches the reference.';
 const trade=d.downforceDelta>60?(d.dragDelta>60?'More cornering load comes with additional straight-line drag.':'The active aero mode reduces the modeled drag trade-off.') : d.downforceDelta< -60?'Less aero load can help straight-line speed but reduces available corner grip.':'Aero load is similar; tyre, fuel and mechanical settings can still change pace.';
 setValue('engineer-note',benefit+' '+trade);
 $('sectors').innerHTML=candidate.sectors.map((s,i)=>'<div><span>S'+(i+1)+'</span><strong>'+fmt(s,3)+' s</strong><span class="'+(d.sectorDeltas[i]<-.001?'positive':d.sectorDeltas[i]>.001?'negative':'neutral')+'">'+signed(d.sectorDeltas[i],3)+' s</span></div>').join('');
}
function renderAll(){setValue('track-title',CIRCUITS[circuit].name);$('car-visual').innerHTML=carSVG();renderTrack();renderMetrics();renderPlayback();renderRuns()}
const CH={speed:{unit:'km/h',scale:1},throttle:{unit:'%',scale:100},brake:{unit:'%',scale:100},lateralG:{unit:'g',scale:1},downforce:{unit:'N',scale:1},drag:{unit:'N',scale:1}};
function chart(){const canvas=$('chart'),rect=canvas.getBoundingClientRect(),dpi=window.devicePixelRatio||1,w=rect.width,h=rect.height;if(w<20||h<20)return;if(canvas.width!==Math.round(w*dpi)||canvas.height!==Math.round(h*dpi)){canvas.width=Math.round(w*dpi);canvas.height=Math.round(h*dpi)}const ctx=canvas.getContext('2d');ctx.setTransform(dpi,0,0,dpi,0,0);ctx.clearRect(0,0,w,h);
 const key=$('channel').value,{scale,unit}=CH[key],points=candidate.points,ref=reference.points, max=Math.max(1,...points.map(p=>p[key]*scale),...ref.map(p=>p[key]*scale))*1.12;
 const padded={l:47,r:15,t:16,b:28},pw=w-padded.l-padded.r,ph=h-padded.t-padded.b,x=i=>padded.l+pw*i/(points.length-1),y=v=>padded.t+ph*(1-v*scale/max);
 ctx.font='11px monospace';ctx.textAlign='right';ctx.fillStyle='#a8bacb';ctx.strokeStyle='#25394b';
 for(let i=0;i<=4;i++){const yy=padded.t+ph*i/4;ctx.beginPath();ctx.moveTo(padded.l,yy);ctx.lineTo(w-padded.r,yy);ctx.stroke();ctx.fillText(fmt(max*(1-i/4),key==='lateralG'?1:0),padded.l-5,yy+4)}
 ctx.textAlign='center';for(let i=0;i<=4;i++){const xx=padded.l+pw*i/4;ctx.fillText(fmt(CIRCUITS[circuit].length*i/4000,1)+'k',xx,h-8)}
 function line(arr,color,dash){ctx.beginPath();ctx.lineWidth=1.8;ctx.strokeStyle=color;ctx.setLineDash(dash);arr.forEach((p,i)=>{if(i===0)ctx.moveTo(x(i),y(p[key]));else ctx.lineTo(x(i),y(p[key]))});ctx.stroke();ctx.setLineDash([])}
 line(ref,'#91b0d5',[5,4]);line(points,'#d7ff58',[]);
 const p=pointAtTime(candidate,currentTime);ctx.strokeStyle='#f0f5fb';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x(p.i),padded.t);ctx.lineTo(x(p.i),h-padded.b);ctx.stroke();ctx.beginPath();ctx.arc(x(p.i),y(p[key]),4,0,Math.PI*2);ctx.fillStyle='#d7ff58';ctx.fill();
 setValue('chart-readout',fmt(p.distance,0)+' m · '+fmt(p[key]*scale,key==='lateralG'?2:0)+' '+unit);
}
function renderPlayback(persisted=null){
 const p=pointAtTime(candidate,currentTime),ghost=pointAtTime(reference,Math.min(currentTime,reference.lapTime));
 $('car-marker')?.setAttribute('cx',p.x);$('car-marker')?.setAttribute('cy',p.y);
 $('ghost-marker')?.setAttribute('cx',ghost.x);$('ghost-marker')?.setAttribute('cy',ghost.y);
 $('scrub').value=Math.round(1000*currentTime/candidate.lapTime);setValue('lap-position',fmt(p.distance,0)+' m · '+formatLap(currentTime));const live=persisted??p;carView?.update(setup,{...p,...live},candidate.aero.frontBalance/100);setValue('studio-speed',fmt(live.speed,0)+' km/h');setValue('studio-df',fmt(live.downforce/1000,2)+' kN');setValue('studio-drag',fmt(live.drag/1000,2)+' kN');setValue('studio-balance',fmt(candidate.aero.frontBalance,1)+' / '+fmt(100-candidate.aero.frontBalance,1)+'%');setValue('studio-long',signed(live.longitudinalG,2)+' g');setValue('live-speed',fmt(live.speed,0)+' km/h');setValue('live-throttle',fmt(live.throttle*100,0)+'%');setValue('live-brake',fmt(live.brake*100,0)+'%');setValue('live-g',fmt(live.lateralG,2)+' g');chart();
}
function frame(ts){if(!playing)return;if(lastFrame)currentTime+=Math.min(0.1,(ts-lastFrame)/1000)*Number($('speed').value);lastFrame=ts;if(currentTime>=candidate.lapTime){currentTime=candidate.lapTime;stop();renderPlayback();return}renderPlayback();raf=requestAnimationFrame(frame)}
function togglePlay(){if(playing){stop();return}if(currentTime>=candidate.lapTime)currentTime=0;playing=true;$('play').textContent='Pause';$('studio-play').textContent='Pause';lastFrame=0;raf=requestAnimationFrame(frame)}
function getLocal(){try{const v=JSON.parse(localStorage.getItem('apexlab:runs:v1')||'[]');return Array.isArray(v)?v.filter(x=>x.id&&x.circuit&&x.setup).slice(0,60):[]}catch{return []}}
function setLocal(runs){try{localStorage.setItem('apexlab:runs:v1',JSON.stringify(runs.slice(0,60)))}catch{writeNotice('Run saved for this session; persistent browser storage is unavailable.')}}
async function detectServer(){try{const h=await fetch('/api/health',{signal:AbortSignal.timeout(1800),headers:{Accept:'application/json'}});if(h.ok&&h.headers.get('content-type')?.includes('application/json')){const j=await h.json();server=j.database==='postgresql'&&j.ready===true;if(server){setValue('storage','POSTGRESQL CONNECTED');$('storage').classList.add('accent');const rr=await fetch('/api/runs');if(rr.ok){stored=await rr.json();renderRuns()}}}}catch{}}
function renderRuns(){if(!stored.length){$('runs-list').className='empty';$('runs-list').textContent='No saved runs yet.';return}
 $('runs-list').className='table-wrap';$('runs-list').innerHTML='<table class="run-table"><thead><tr><th>Time</th><th>Track</th><th>Setup</th><th>Lap</th><th>Actions</th></tr></thead><tbody>'+stored.map((run,i)=>'<tr><td>'+esc(new Date(run.created_at).toLocaleString())+'</td><td>'+esc(CIRCUITS[run.circuit]?.name??run.circuit)+'</td><td>'+esc('FW '+run.setup.frontWing+' / RW '+run.setup.rearWing+' · '+run.setup.compound)+'</td><td>'+formatLap(run.lap_time)+'</td><td><button data-load="'+i+'">Load</button> <button data-ref="'+i+'">Set ref.</button> '+(server?'<button data-replay="'+i+'">DB replay</button>':'')+'</td></tr>').join('')+'</tbody></table>';
 document.querySelectorAll('[data-load]').forEach(e=>e.onclick=()=>loadRun(Number(e.dataset.load),false));document.querySelectorAll('[data-ref]').forEach(e=>e.onclick=()=>loadRun(Number(e.dataset.ref),true));document.querySelectorAll('[data-replay]').forEach(e=>e.onclick=()=>dbReplay(Number(e.dataset.replay)))}
function loadRun(i,asRef){const r=stored[i];if(!r)return;if(circuit!==r.circuit){circuit=r.circuit;$('circuit').value=circuit;referenceSetup={...DEFAULT}}
 if(asRef)referenceSetup=sanitize(r.setup);else{setup=sanitize(r.setup);activePreset='';syncControls()}recompute();writeNotice(asRef?'Reference loaded from saved experiment.':'Saved setup loaded.')}
async function saveRun(){const b=$('save');b.disabled=true;try{
 const record={id:crypto.randomUUID(),created_at:new Date().toISOString(),circuit,setup:{...setup},lap_time:candidate.lapTime,reference_lap:reference.lapTime,model_version:candidate.version};
 if(server){const response=await fetch('/api/runs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...record,points:candidate.points})});if(!response.ok)throw Error('Database save returned '+response.status);const r=await response.json();stored=[r,...stored].slice(0,60);writeNotice('Run and '+candidate.points.length+' telemetry samples saved to PostgreSQL.');}
 else{stored=[record,...stored].slice(0,60);setLocal(stored);writeNotice('Run saved in this browser. The full-stack deployment supports PostgreSQL storage.')}
 renderRuns();
 }catch(e){writeNotice('Could not save: '+e.message)}finally{b.disabled=false}}
function dbReplay(i){if(!server)return;loadRun(i,false);stop();const r=stored[i],proto=location.protocol==='https:'?'wss:':'ws:';const ws=new WebSocket(proto+'//'+location.host+'/api/replay/'+encodeURIComponent(r.id)+'?rate='+$('speed').value);telemetrySocket=ws;playing=true;$('play').textContent='Pause';$('studio-play').textContent='Pause';writeNotice('Streaming persisted telemetry from PostgreSQL via WebSocket.');ws.onmessage=e=>{try{const v=JSON.parse(e.data);if(v.kind==='sample'){currentTime=v.time;renderPlayback(v)}else if(v.kind==='error'){writeNotice(v.message);stop()}else if(v.kind==='done'){stop();currentTime=candidate.lapTime;renderPlayback()}}catch{}};ws.onerror=()=>{writeNotice('Database replay connection unavailable.');stop()};ws.onclose=()=>{if(telemetrySocket===ws)stop()}}
function download(name,content,type){const a=document.createElement('a'),blob=new Blob([content],{type});a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function renderSweep(){const best=sweepResults[0],worst=sweepResults.at(-1),w=[2,4,6,8,10];$('sweep-result').className='';$('sweep-result').innerHTML='<p class="small-note"><strong style="color:var(--lime)">Best tested: FW '+best.frontWing+' / RW '+best.rearWing+' — '+formatLap(best.lapTime)+'</strong> · '+signed(best.lapTime-candidate.lapTime,3)+' s vs current. Select a cell to apply.</p><div class="sweep-grid"><div class="axis">FW / RW</div>'+w.map(x=>'<div class="axis">'+x+'</div>').join('')+w.map(f=>'<div class="axis">'+f+'</div>'+w.map(r=>{const x=sweepResults.find(v=>v.frontWing===f&&v.rearWing===r),t=(x.lapTime-best.lapTime)/Math.max(.0001,worst.lapTime-best.lapTime);return '<button class="cell '+(x===best?'best':'')+'" data-fw="'+f+'" data-rw="'+r+'" style="background:hsl('+fmt(110-95*t,0)+' 34% '+fmt(25-7*t,0)+'%)" aria-label="Front wing '+f+', rear wing '+r+', predicted '+fmt(x.lapTime,3)+' seconds">'+fmt(x.lapTime,2)+'</button>'}).join('')).join('')+'</div>';
 document.querySelectorAll('[data-fw]').forEach(e=>e.onclick=()=>{setup.frontWing=Number(e.dataset.fw);setup.rearWing=Number(e.dataset.rw);activePreset='';syncControls();recompute();writeNotice('Applied wing combination from simulation sweep.');})}
$('circuit').innerHTML=Object.entries(CIRCUITS).map(([id,t])=>'<option value="'+id+'">'+t.name+'</option>').join('');$('circuit').value=circuit;
$('circuit').onchange=()=>{circuit=$('circuit').value;recompute()};
$('baseline').onclick=()=>{referenceSetup={...setup};recompute();writeNotice('Current setup copied to reference. Change settings to compare a new candidate.')};
$('reset').onclick=()=>{setup={...DEFAULT};activePreset='balanced';syncControls();recompute();writeNotice('Default setup restored; reference retained.')};
document.querySelectorAll('[data-preset]').forEach(el=>el.onclick=()=>{activePreset=el.dataset.preset;setup={...PRESETS[activePreset]};syncControls();recompute()});
$('run').onclick=()=>{recompute();togglePlay();writeNotice('Flying lap replay running. Pause or scrub to inspect the telemetry.')};
$('play').onclick=togglePlay;$('studio-play').onclick=togglePlay;$('restart').onclick=()=>{stop();currentTime=0;renderPlayback()};
$('scrub').oninput=()=>{stop();currentTime=candidate.lapTime*Number($('scrub').value)/1000;renderPlayback()};
$('channel').onchange=chart;$('chart').addEventListener('pointermove',e=>{if(playing)return;const r=$('chart').getBoundingClientRect(),f=clamp((e.clientX-r.left-47)/(r.width-62),0,1);currentTime=candidate.points[Math.round(f*(candidate.points.length-1))].time;renderPlayback()});
$('sweep').onclick=()=>{const b=$('sweep');b.disabled=true;b.textContent='Testing…';setTimeout(()=>{try{sweepResults=sweep(circuit,setup);renderSweep()}finally{b.disabled=false;b.textContent='Test 25 wing pairs'}},10)};
$('save').onclick=saveRun;$('export').onclick=()=>download('apexlab-'+circuit+'-telemetry.csv',csv(candidate),'text/csv');$('export-json').onclick=()=>download('apexlab-'+circuit+'-experiment.json',JSON.stringify({candidate,reference,comparison:compare(reference,candidate)},null,2),'application/json');
$('help').onclick=()=>$('model-dialog').showModal();$('close-help').onclick=()=>$('model-dialog').close();new ResizeObserver(chart).observe($('chart'));
stored=getLocal();buildControls();syncControls();renderAll();detectServer();
