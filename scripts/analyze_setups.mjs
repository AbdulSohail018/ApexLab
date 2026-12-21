/**
 * Reproducible virtual setup study. No stochastic data or manufacturer coefficients.
 * Run: node scripts/analyze_setups.mjs from repository root.
 */
import {simulate, CIRCUITS, DEFAULT, COMPOUNDS, MODEL_VERSION} from '../dist/model.mjs';
import {writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),out=resolve(root,'analysis');
await mkdir(out,{recursive:true});
const scenarios={
 dry:{name:'Dry race',description:'Medium tyres, 3 laps old; 32 kg fuel; 35 °C; dry; nominal power',setup:{...DEFAULT}},
 quali:{name:'Qualifying',description:'Fresh soft tyres; 7 kg fuel; 35 °C; dry; 105% model power',setup:{...DEFAULT,compound:'soft',tyreAge:0,fuel:7,power:105}},
 heavy:{name:'Heavy-fuel stint',description:'Hard tyres, 8 laps old; 90 kg fuel; 42 °C; dry; 95% power',setup:{...DEFAULT,compound:'hard',tyreAge:8,fuel:90,temperature:42,power:95}},
 mixed:{name:'Damp crossover',description:'Intermediate tyres, 3 laps old; 45 kg fuel; 25 °C; wetness 0.45',setup:{...DEFAULT,compound:'intermediate',fuel:45,temperature:25,wetness:.45}},
 wet:{name:'Heavy rain',description:'Wet tyres, 3 laps old; 36 kg fuel; 22 °C; wetness 0.88',setup:{...DEFAULT,compound:'wet',fuel:36,temperature:22,wetness:.88}}
};
const grid=[2,4,6,8,10];
const heatmaps={},summary=[],wingRows=[],mechanicalRows=[],tyreRows=[];
const round=(v,d=3)=>Number(v.toFixed(d));
const compact=r=>({lap_time_s:round(r.lapTime),sector_1_s:round(r.sectors[0]),sector_2_s:round(r.sectors[1]),sector_3_s:round(r.sectors[2]),top_speed_kmh:round(r.topSpeed,2),peak_lateral_g:round(r.maxLateralG,3),downforce_300_kn:round(r.aero.downforce300/1000,3),drag_300_kn:round(r.aero.drag300/1000,3),drag_energy_mj:round(r.dragEnergyMJ,3)});
function solar(c,s,stage,setup,b){const raw=simulate(c,setup),r={circuit:c,scenario:s,stage,front_wing:setup.frontWing,rear_wing:setup.rearWing,ride_height_mm:setup.rideHeight,pressure_psi:setup.pressure,stiffness:setup.stiffness,front_brake_bias_pct:setup.brakeBias,aero_mode:setup.aeroMode,compound:setup.compound,fuel_kg:setup.fuel,tyre_age_laps:setup.tyreAge,track_temp_c:setup.temperature,wetness:setup.wetness,power_pct:setup.power,...compact(raw),delta_vs_baseline_s:round(raw.lapTime-b)};return {row:r,setup,raw}}
for(const c of Object.keys(CIRCUITS))for(const [s,scenario] of Object.entries(scenarios)){
 const baseline=simulate(c,scenario.setup),b=baseline.lapTime;
 const base=solar(c,s,'baseline',scenario.setup,b);
 let wings=[];
 for(const f of grid)for(const r of grid){const x=solar(c,s,'wing_grid',{...scenario.setup,frontWing:f,rearWing:r},b);wings.push(x);wingRows.push(x.row)}
 wings.sort((a,b)=>a.raw.lapTime-b.raw.lapTime);
 heatmaps[c+'-'+s]=wings.map(x=>({f:x.setup.frontWing,r:x.setup.rearWing,t:x.raw.lapTime}));
 const retained=[...wings.slice(0,3),base];
 let tuned=[base,...wings.slice(0,3)];
 const ride= s==='wet'?[39,47,55]:[34,39,47],pressure=[21,23,25],stiff=[3.5,5.5,7.5],brakes=s==='wet'||s==='mixed'?[53,54.5,56]:[54.5,56,58];
 // Bounded staged experiment: test the top 3 wing pairs plus current reference.
 // Normal aero mode fixed in primary grid; evaluate illustrative low-drag separately.
 for(const w of retained)for(const rh of ride)for(const pr of pressure)for(const st of stiff)for(const bias of brakes){
  const x=solar(c,s,'mechanical_grid',{...scenario.setup,frontWing:w.setup.frontWing,rearWing:w.setup.rearWing,rideHeight:rh,pressure:pr,stiffness:st,brakeBias:bias},b);
  tuned.push(x);mechanicalRows.push(x.row);
 }
 tuned.sort((a,b)=>a.raw.lapTime-b.raw.lapTime);
 const best=tuned[0], low=solar(c,s,'low_drag_mode',{...best.setup,aeroMode:'low-drag'},b);
 mechanicalRows.push(low.row);
 const finalBest=low.raw.lapTime<best.raw.lapTime?low:best;
 const tyreTrials=Object.keys(COMPOUNDS).map(compound=>solar(c,s,'compound_only',{...scenario.setup,compound},b)).sort((a,b)=>a.raw.lapTime-b.raw.lapTime);
 tyreTrials.forEach(x=>tyreRows.push(x.row));
 summary.push({circuit:c,scenario:s,scenario_description:scenario.description,baseline:base.row,wing_winner:wings[0].row,tuned_winner:finalBest.row,standard_aero_tuned_winner:best.row,
 low_drag_delta_s:round(low.raw.lapTime-best.raw.lapTime),compound_winner:tyreTrials[0].row,wing_count:wings.length,mechanical_count:retained.length*ride.length*pressure.length*stiff.length*brakes.length,note:'Best among tested candidates; environmental inputs held fixed.'});
 console.log(CIRCUITS[c].name,scenario.name,round(b),'→',finalBest.row.lap_time_s,finalBest.row.front_wing+'/'+finalBest.row.rear_wing,'tyre trial winner',tyreTrials[0].row.compound);
}
const rows=[...wingRows,...mechanicalRows,...tyreRows];
function toCSV(rows){const keys=Object.keys(rows[0]);return [keys.join(','),...rows.map(r=>keys.map(k=>String(r[k])).join(','))].join('\n')+'\n'}
await Promise.all([writeFile(resolve(out,'wing_grid.csv'),toCSV(wingRows)),writeFile(resolve(out,'mechanical_grid.csv'),toCSV(mechanicalRows)),writeFile(resolve(out,'tyre_trials.csv'),toCSV(tyreRows)),writeFile(resolve(out,'setup_study.json'),JSON.stringify({model_version:MODEL_VERSION,method:'fixed-condition bounded staged search',comparisons:summary,counts:{wing:wingRows.length,mechanical:mechanicalRows.length,tyre:tyreRows.length}},null,2)+'\n')]);
const fmt=(x,d=3)=>Number(x).toFixed(d),delta=(x)=> (x>0?'+':'')+fmt(x,3);
const escape=s=>s.replace(/[&<>]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[x]));
function heatmapSVG(){
 let svg='<svg xmlns="http://www.w3.org/2000/svg" width="1180" height="410" viewBox="0 0 1180 410"><rect width="1180" height="410" rx="12" fill="#111b27"/><text x="30" y="34" font-size="20" font-weight="bold" fill="#edf4fb">Dry race · front / rear wing sweep</text><text x="30" y="55" font-size="13" fill="#b1c4d3">Same medium tyres, 32 kg fuel, weather and power; numbers are simulated lap seconds.</text>';
 for(const [j,c] of Object.keys(CIRCUITS).entries()){
  const X=30+j*390,Y=91,arr=heatmaps[c+'-dry'],min=Math.min(...arr.map(x=>x.t)),max=Math.max(...arr.map(x=>x.t)),best=arr.reduce((a,b)=>a.t<b.t?a:b);
  svg+='<text x="'+(X+156)+'" y="'+Y+'" text-anchor="middle" font-size="15" font-weight="bold" fill="#edf4fb">'+escape(CIRCUITS[c].name)+'</text><text x="'+(X+156)+'" y="'+(Y+18)+'" text-anchor="middle" font-size="10" fill="#b1c4d3">Rear wing →</text>';
  for(let i=0;i<5;i++) {svg+='<text x="'+(X+44+i*56+26)+'" y="'+(Y+40)+'" text-anchor="middle" fill="#b1c4d3" font-size="12">'+grid[i]+'</text><text x="'+(X+30)+'" y="'+(Y+59+i*42+14)+'" text-anchor="middle" fill="#b1c4d3" font-size="12">'+grid[i]+'</text>'}
  svg+='<text x="'+(X+5)+'" y="'+(Y+155)+'" text-anchor="middle" fill="#b1c4d3" font-size="11" transform="rotate(-90 '+(X+5)+' '+(Y+155)+')">Front wing →</text>';
  for(const row of arr){const i=grid.indexOf(row.f), k=grid.indexOf(row.r),x=X+44+k*56,y=Y+49+i*42,t=(row.t-min)/Math.max(.000001,max-min),fill='hsl('+Math.round(125-115*t)+',45%,'+Math.round(24+4*(1-t))+'%)',isBest=row===best;
   svg+='<rect x="'+x+'" y="'+y+'" width="53" height="39" rx="4" fill="'+fill+'" stroke="'+(isBest?'#d7ff58':'#28394c')+'" stroke-width="'+(isBest?3:1)+'"/><text x="'+(x+26.5)+'" y="'+(y+24)+'" text-anchor="middle" font-family="monospace" font-size="11" fill="#f0f5fa">'+row.t.toFixed(2)+'</text>';}
  svg+='<text x="'+(X+44)+'" y="'+(Y+280)+'" fill="#d7ff58" font-size="12">Best FW '+best.f+' / RW '+best.r+' · '+best.t.toFixed(3)+' s</text>';
 }
 return svg+'<text x="30" y="398" font-size="12" fill="#b1c4d3">Green = faster within each circuit. Outlined cell = fastest among 25 tested pairs. Color scales are independent.</text></svg>';
}
function comparisonSVG(){const w=1000,h=580,max=Math.max(0.01,...summary.map(x=>x.baseline.lap_time_s-x.tuned_winner.lap_time_s));let svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'"><rect width="'+w+'" height="'+h+'" rx="12" fill="#111b27"/><text x="28" y="32" fill="#edf4fb" font-size="20" font-weight="bold">Estimated lap-time gain vs condition-matched baseline</text><text x="28" y="53" fill="#b1c4d3" font-size="13">Agreement within a simplified model, not aerodynamic measurement.</text>';
 for(const [i,s] of summary.entries()){const y=78+i*32,gain=Math.max(0,s.baseline.lap_time_s-s.tuned_winner.lap_time_s),width=gain/max*600;svg+='<text x="28" y="'+(y+14)+'" fill="#edf4fb" font-size="12">'+escape(CIRCUITS[s.circuit].name+' / '+scenarios[s.scenario].name)+'</text><rect x="285" y="'+y+'" width="600" height="19" rx="4" fill="#26394b"/><rect x="285" y="'+y+'" width="'+width+'" height="19" rx="4" fill="#6fe2cb"/><text x="'+Math.min(935,295+width)+'" y="'+(y+14)+'" fill="#d7ff58" font-family="monospace" font-size="12">'+gain.toFixed(3)+' s</text>';}
 return svg+'</svg>';
}
await Promise.all([writeFile(resolve(out,'dry-wing-heatmap.svg'),heatmapSVG()),writeFile(resolve(out,'scenario-gains.svg'),comparisonSVG())]);
let md='# ApexLab Race Engineering — Setup Analysis Report\n\n> **Engineering scope:** software simulation on fictional circuits, not a calibrated F1 car, wind tunnel, CFD result or prescription for real-world racing. All numbers below were generated from the current deterministic model '+MODEL_VERSION+'. The independently archived Hamilton Silverstone lap is not used to tune or validate these optima.\n\n';
md+='## Executive summary\n\nWe ran '+wingRows.length+' controlled wing trials, '+mechanicalRows.length+' additional bounded setup/low-drag trials, and '+tyreRows.length+' compound-only trials across '+summary.length+' circuit/condition combinations. The engine compares candidate and reference over the same closed circuit. The objective is minimum estimated flying-lap time, with speed, grip and aerodynamic metrics as trade-off measures. Environmental settings and starting fuel are held constant within each scenario; the result is a ranked engineering sensitivity study, not a global optimum.\n\n';
md+='![Estimated gains across all scenarios](scenario-gains.svg)\n\n## Scenario definitions\n\n| Scenario | Conditions held fixed |\n|---|---|\n'+Object.values(scenarios).map(s=>'| '+s.name+' | '+s.description+' |').join('\n')+'\n\nAll start from front/rear wing 5.5/5.5, ride height 40 mm, pressure 23 psi, front brake bias 56%, stiffness 5/10 and standard aero mode. Track parameters are defined in [model.mjs](../dist/model.mjs); none represent a surveyed F1 circuit.\n\n';
md+='## Best wing pair, fixed baseline mechanics\n\n![Three dry race wing heatmaps with exact lap times](dry-wing-heatmap.svg)\n\nThe main wing grid evaluates front and rear levels 2, 4, 6, 8 and 10 independently. It fixes every other control, including tyres, fuel and weather. In the heatmap, the lowest elapsed time within that circuit is outlined. Contrast a low-downforce straight-line setup with a high-downforce technical one.\n\n| Circuit | Scenario | Baseline lap (s) | Best FW / RW | Best wing lap (s) | Delta (s) | Top speed (km/h) | Downforce @300 (kN) | Drag @300 (kN) |\n|---|---|---:|---:|---:|---:|---:|---:|---:|\n';
md+=summary.map(x=>'| '+[CIRCUITS[x.circuit].name,scenarios[x.scenario].name,fmt(x.baseline.lap_time_s),x.wing_winner.front_wing+' / '+x.wing_winner.rear_wing,fmt(x.wing_winner.lap_time_s),delta(x.wing_winner.delta_vs_baseline_s),fmt(x.wing_winner.top_speed_kmh,1),fmt(x.wing_winner.downforce_300_kn,2),fmt(x.wing_winner.drag_300_kn,2)].join(' | ')+' |').join('\n');
md+='\n\n## Bounded multi-parameter setup recommendations\n\nThe second stage retains the three fastest wing pairs plus the reference pair and sweeps three values each for ride height, pressure, stiffness and brake bias. The final low-drag comparison is evaluated only for the best standard-aero candidate. We retain the original baseline and the wing-only candidates to keep the final result no worse than those actually tested. This is a staged grid search, **not** an exhaustive joint search.\n\n| Circuit | Scenario | FW / RW | Ride (mm) | Pressure (psi) | Stiffness /10 | Front bias % | Aero mode | Best lap (s) | Delta vs baseline (s) |\n|---|---|---:|---:|---:|---:|---:|---|---:|---:|\n';
md+=summary.map(x=>{const w=x.tuned_winner;return '| '+[CIRCUITS[x.circuit].name,scenarios[x.scenario].name,w.front_wing+' / '+w.rear_wing,w.ride_height_mm,w.pressure_psi,w.stiffness,w.front_brake_bias_pct,w.aero_mode,fmt(w.lap_time_s),delta(w.delta_vs_baseline_s)].join(' | ')+' |'}).join('\n');
md+='\n\n## Compound-only sensitivity\n\nThe tyre study switches only compound while maintaining **the same wing, mechanical setup, tyre age, fuel, weather and power** from the baseline. The fastest estimated compound may not be the same as the scenario baseline. It is not a tyre strategy forecast across stints, and no additional combined optimum is claimed.\n\n| Circuit | Scenario | Baseline compound | Best tested compound | Lap (s) | Delta (s) |\n|---|---|---|---|---:|---:|\n';
md+=summary.map(x=>'| '+[CIRCUITS[x.circuit].name,scenarios[x.scenario].name,x.baseline.compound,x.compound_winner.compound,fmt(x.compound_winner.lap_time_s),delta(x.compound_winner.delta_vs_baseline_s)].join(' | ')+' |').join('\n');
md+='\n\n## Engineering interpretation and example test procedure\n\n';
for(const c of Object.keys(CIRCUITS)){
 let x=summary.find(r=>r.circuit===c&&r.scenario==='dry'),w=x.wing_winner,t=x.tuned_winner;
 md+='- **'+CIRCUITS[c].name+' / dry:** wing-only '+w.front_wing+'/'+w.rear_wing+' achieved '+fmt(w.lap_time_s)+' s versus '+fmt(x.baseline.lap_time_s)+' s at reference; top speed '+fmt(w.top_speed_kmh,1)+' km/h and estimated drag '+fmt(w.drag_300_kn,2)+' kN at 300 km/h. Tuning the additional controls yielded '+fmt(t.lap_time_s)+' s in the bounded grid.\n';
}
md+='- In this model, some technical-circuit optima land at the maximum tested wing setting (10/10). A boundary result means the searched model is still rewarding extra load at that point; it is a reason to refine the aero/load-sensitivity model or extend a physically validated range, not a reason to assume maximum wing is correct for a real car.\n- Soft tyres winning a compound-only test during a dry heavy-fuel scenario does **not** mean softs are the best race stint choice: this is one flying lap at a fixed tyre age. A multi-lap degradation/strategy study would be needed to compare total stint or race time.\n- The low-drag mode is deliberately illustrative. A model result in favor of it is not evidence that a specific 2026 regulation-compliant aero mechanism or Mercedes configuration will improve performance.\n';
md+='- To reproduce a row: choose the named virtual circuit, select or enter the fixed scenario conditions above, set the baseline, enter the proposed wing and mechanical levels, and run the lap. Compare sector times and the full speed-distance trace before saving. The summary CSV and JSON contain exact baseline and result values; displayed three-decimal rounding can cause small differences.\n- A high lap-time gain in a model should trigger checks of assumptions and constraints, especially ride-height and tyre/load curves. It does not mean the change would gain that time on a real car.\n- Comfort, tyre thermal evolution, wind, dynamic ride height, safety, tyre/power-unit regulations and multi-lap reliability are not modeled. Real car constraints, private data and calibration are needed before a track decision. Never infer a setup recommendation for actual Mercedes hardware.\n\n## Reproducibility and files\n\nFrom the project root, run `npm run analyze` (or `node scripts/analyze_setups.mjs`). No database or network is required for deterministic analysis. The script rewrites the report, charts and data with the current model version.\n\n- [setup_study.json](setup_study.json): machine-readable baseline, wing winner, final tuned winner and compound-only winner.\n- [wing_grid.csv](wing_grid.csv): all '+wingRows.length+' wing trials.\n- [mechanical_grid.csv](mechanical_grid.csv): all '+mechanicalRows.length+' additional tests including one illustrative low-drag comparison per scenario.\n- [tyre_trials.csv](tyre_trials.csv): all '+tyreRows.length+' compound-only comparisons.\n- [dry-wing-heatmap.svg](dry-wing-heatmap.svg), [scenario-gains.svg](scenario-gains.svg): generated independent scales and modeled gains.\n\nEach row includes the exact input parameters, lap/sector times, top speed, peak lateral load, load/drag at 300 km/h and estimated drag energy. The full simulator and automated validation are documented in the [README](../README.md), [model assumptions](../MODEL.md), and [validation report](../VALIDATION.md).\n';
await writeFile(resolve(out,'SETUP_ANALYSIS.md'),md);
console.log('Done:',rows.length,'evaluated output rows');
