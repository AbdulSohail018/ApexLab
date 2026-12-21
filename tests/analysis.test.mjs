import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {simulate, DEFAULT, MODEL_VERSION} from '../dist/model.mjs';
const j=JSON.parse(await readFile(new URL('../analysis/setup_study.json',import.meta.url),'utf8'));
const wings=(await readFile(new URL('../analysis/wing_grid.csv',import.meta.url),'utf8')).trim().split('\n');
const mechanical=(await readFile(new URL('../analysis/mechanical_grid.csv',import.meta.url),'utf8')).trim().split('\n');
const tyres=(await readFile(new URL('../analysis/tyre_trials.csv',import.meta.url),'utf8')).trim().split('\n');
test('analysis covers 15 conditions and CSV counts agree with machine-readable manifest',()=>{
 assert.equal(j.model_version,MODEL_VERSION);
 assert.equal(j.comparisons.length,15);
 assert.equal(new Set(j.comparisons.map(x=>x.circuit+' '+x.scenario)).size,15);
 assert.equal(wings.length-1,375);assert.equal(mechanical.length-1,4875);assert.equal(tyres.length-1,75);
 assert.deepEqual(j.counts,{wing:375,mechanical:4875,tyre:75});
});
test('tuned results are feasible, condition matched, and exactly reproducible at report precision',()=>{
 for(const x of j.comparisons){
   const b=x.baseline,r=x.tuned_winner,w=x.wing_winner;
   assert(r.lap_time_s<=b.lap_time_s+0.001);assert(r.lap_time_s<=w.lap_time_s+0.001);
   for(const k of ['compound','fuel_kg','tyre_age_laps','track_temp_c','wetness','power_pct'])assert.equal(b[k],r[k],k);
   const setup={...DEFAULT,frontWing:r.front_wing,rearWing:r.rear_wing,rideHeight:r.ride_height_mm,pressure:r.pressure_psi,stiffness:r.stiffness,brakeBias:r.front_brake_bias_pct,aeroMode:r.aero_mode,compound:r.compound,fuel:r.fuel_kg,tyreAge:r.tyre_age_laps,temperature:r.track_temp_c,wetness:r.wetness,power:r.power_pct};
   assert(Math.abs(simulate(x.circuit,setup).lapTime-r.lap_time_s)<0.00051);
   assert(Math.abs(r.delta_vs_baseline_s-(r.lap_time_s-b.lap_time_s))<0.002);
 }
});
