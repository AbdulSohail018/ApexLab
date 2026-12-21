import test from 'node:test';
import assert from 'node:assert/strict';
import {CIRCUITS,DEFAULT,PRESETS,RANGES,simulate,compare,sanitize,sweep,trackGeometry,formatLap,pointAtTime,csv} from '../dist/model.mjs';

function invariant(run){
 assert(Number.isFinite(run.lapTime) && run.lapTime>35 && run.lapTime<240);
 assert(Math.abs(run.sectors.reduce((a,b)=>a+b,0)-run.lapTime)<1e-8);
 assert(run.topSpeed>100&&run.topSpeed<390);
 assert(run.points.length>=400);
 for(const [i,p] of run.points.entries()){
   assert.equal(p.i,i);
   for (const val of Object.values(p)) assert(Number.isFinite(val));
   assert(p.speed>0&&p.speed<=run.topSpeed+1e-9);
   assert(p.throttle>=0&&p.throttle<=1&&p.brake>=0&&p.brake<=1);
   assert(!(p.throttle>0 && p.brake>0));assert(p.downforce>=0&&p.drag>=0);
   if(i){assert(p.time>run.points[i-1].time);assert(p.distance>run.points[i-1].distance);}
 }
 assert(run.points.at(-1).time<run.lapTime);
}
for(const id of Object.keys(CIRCUITS)){
 for(const [preset,s] of Object.entries(PRESETS)){
   test(id+' / '+preset+' — monotonic telemetry, sectors and finite estimates',()=>invariant(simulate(id,s)));
 }
 test(id+' closed circuit and sector geometry',()=>{const t=trackGeometry(id);assert.equal(t.pts.length,t.count);assert(Math.abs(t.count*t.ds-t.length)<1e-7);assert(t.curves.some(k=>k>.01));assert(t.curves.some(k=>k<.001))});
 test(id+' wing sweep evaluates and ranks 25 distinct combinations',()=>{const rows=sweep(id,DEFAULT);assert.equal(rows.length,25);assert.equal(new Set(rows.map(r=>r.frontWing+':'+r.rearWing)).size,25);assert(rows.every(r=>Number.isFinite(r.lapTime)&&r.lapTime>0));assert(rows.every((r,i)=>!i||r.lapTime>=rows[i-1].lapTime));assert(Math.abs(rows[0].lapTime-simulate(id,{...DEFAULT,frontWing:rows[0].frontWing,rearWing:rows[0].rearWing}).lapTime)<1e-9)});
}
test('low drag helps speed-focused track and high downforce helps technical track',()=>{
 assert(simulate('velocity',PRESETS.lowDrag).lapTime<simulate('velocity',PRESETS.highDownforce).lapTime);
 assert(simulate('harbour',PRESETS.highDownforce).lapTime<simulate('harbour',PRESETS.lowDrag).lapTime);
});
test('rear wing raises aero load and drag',()=>{const a=simulate('apex',{...DEFAULT,rearWing:2}),b=simulate('apex',{...DEFAULT,rearWing:9});assert(b.aero.downforce300>a.aero.downforce300);assert(b.aero.drag300>a.aero.drag300);assert(b.topSpeed<a.topSpeed)});
test('more fuel slows same setup and soft wear slows lap',()=>{const r=s=>simulate('apex',s).lapTime;assert(r({...DEFAULT,fuel:100})>r({...DEFAULT,fuel:7}));assert(r({...DEFAULT,compound:'soft',tyreAge:30})>r({...DEFAULT,compound:'soft',tyreAge:0}))});
test('wet weather penalizes dry tyres; wet tyre helps heavy rain',()=>{const dry=simulate('apex',DEFAULT),wetDry=simulate('apex',{...DEFAULT,wetness:.95}),wet=simulate('apex',{...DEFAULT,compound:'wet',wetness:.95});assert(wetDry.lapTime>dry.lapTime);assert(wet.lapTime<wetDry.lapTime)});
test('zero reference delta and deterministic repeated model',()=>{const r=simulate('apex',DEFAULT),a=simulate('apex',DEFAULT);assert.deepEqual(r,a);assert.equal(compare(r,a).lapDelta,0);assert.deepEqual(compare(r,a).sectorDeltas,[0,0,0])});
test('different track compare blocked; invalid settings rejected and numeric ranges clamped',()=>{
 assert.throws(()=>compare(simulate('apex',DEFAULT),simulate('harbour',DEFAULT)));
 assert.throws(()=>simulate('bogus',DEFAULT));
 assert.throws(()=>simulate('apex',{...DEFAULT,frontWing:NaN}));
 assert.throws(()=>simulate('apex',{...DEFAULT,compound:'invalid'}));assert.throws(()=>sanitize({aeroMode:'invalid'}));
 assert.equal(sanitize({fuel:1000}).fuel,105);assert.equal(sanitize({wetness:-3}).wetness,0);
});
for(const [key,[lo,hi]] of Object.entries(RANGES)){
 test('bounds '+key,()=>{invariant(simulate('apex',{...DEFAULT,[key]:lo}));invariant(simulate('apex',{...DEFAULT,[key]:hi}));});
}
test('lap format rounding and indexed replay',()=>{assert.equal(formatLap(59.9999),'1:00.000');assert.equal(formatLap(65.001),'1:05.001');const r=simulate('velocity',DEFAULT);assert.equal(pointAtTime(r,0).i,0);assert.equal(pointAtTime(r,r.lapTime).i,r.points.length-1)});
test('CSV export includes every sample with a header',()=>{const r=simulate('apex',DEFAULT),lines=csv(r).split('\n');assert.equal(lines.length,r.points.length+1);assert.equal(lines[0].split(',').length,10);assert.equal(lines[1].split(',').length,10)});
