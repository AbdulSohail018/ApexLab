# ApexLab Race Engineering — Setup Analysis Report

> **Engineering scope:** software simulation on fictional circuits, not a calibrated F1 car, wind tunnel, CFD result or prescription for real-world racing. All numbers below were generated from the current deterministic model 1.0.0. The independently archived Hamilton Silverstone lap is not used to tune or validate these optima.

## Executive summary

We ran 375 controlled wing trials, 4875 additional bounded setup/low-drag trials, and 75 compound-only trials across 15 circuit/condition combinations. The engine compares candidate and reference over the same closed circuit. The objective is minimum estimated flying-lap time, with speed, grip and aerodynamic metrics as trade-off measures. Environmental settings and starting fuel are held constant within each scenario; the result is a ranked engineering sensitivity study, not a global optimum.

![Estimated gains across all scenarios](scenario-gains.svg)

## Scenario definitions

| Scenario | Conditions held fixed |
|---|---|
| Dry race | Medium tyres, 3 laps old; 32 kg fuel; 35 °C; dry; nominal power |
| Qualifying | Fresh soft tyres; 7 kg fuel; 35 °C; dry; 105% model power |
| Heavy-fuel stint | Hard tyres, 8 laps old; 90 kg fuel; 42 °C; dry; 95% power |
| Damp crossover | Intermediate tyres, 3 laps old; 45 kg fuel; 25 °C; wetness 0.45 |
| Heavy rain | Wet tyres, 3 laps old; 36 kg fuel; 22 °C; wetness 0.88 |

All start from front/rear wing 5.5/5.5, ride height 40 mm, pressure 23 psi, front brake bias 56%, stiffness 5/10 and standard aero mode. Track parameters are defined in [model.mjs](../dist/model.mjs); none represent a surveyed F1 circuit.

## Best wing pair, fixed baseline mechanics

![Three dry race wing heatmaps with exact lap times](dry-wing-heatmap.svg)

The main wing grid evaluates front and rear levels 2, 4, 6, 8 and 10 independently. It fixes every other control, including tyres, fuel and weather. In the heatmap, the lowest elapsed time within that circuit is outlined. Contrast a low-downforce straight-line setup with a high-downforce technical one.

| Circuit | Scenario | Baseline lap (s) | Best FW / RW | Best wing lap (s) | Delta (s) | Top speed (km/h) | Downforce @300 (kN) | Drag @300 (kN) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Velocity Park | Dry race | 79.764 | 4 / 2 | 79.324 | -0.440 | 331.0 | 16.06 | 5.38 |
| Velocity Park | Qualifying | 77.013 | 4 / 2 | 76.544 | -0.468 | 336.7 | 16.06 | 5.38 |
| Velocity Park | Heavy-fuel stint | 83.557 | 4 / 2 | 83.148 | -0.409 | 324.9 | 16.06 | 5.38 |
| Velocity Park | Damp crossover | 86.075 | 6 / 4 | 86.002 | -0.073 | 314.9 | 19.27 | 6.25 |
| Velocity Park | Heavy rain | 91.442 | 8 / 6 | 91.294 | -0.148 | 301.5 | 22.47 | 7.13 |
| Apex International | Dry race | 85.419 | 10 / 10 | 83.652 | -1.767 | 284.2 | 27.59 | 8.50 |
| Apex International | Qualifying | 81.753 | 10 / 10 | 80.238 | -1.515 | 289.0 | 27.59 | 8.50 |
| Apex International | Heavy-fuel stint | 90.568 | 10 / 10 | 88.599 | -1.969 | 277.7 | 27.59 | 8.50 |
| Apex International | Damp crossover | 95.664 | 10 / 10 | 92.931 | -2.733 | 282.5 | 27.59 | 8.50 |
| Apex International | Heavy rain | 104.439 | 10 / 10 | 100.917 | -3.522 | 282.0 | 27.59 | 8.50 |
| Harbour Circuit | Dry race | 75.696 | 10 / 10 | 73.113 | -2.583 | 280.9 | 27.59 | 8.50 |
| Harbour Circuit | Qualifying | 72.209 | 10 / 10 | 69.813 | -2.396 | 286.4 | 27.59 | 8.50 |
| Harbour Circuit | Heavy-fuel stint | 80.636 | 10 / 10 | 77.866 | -2.770 | 274.6 | 27.59 | 8.50 |
| Harbour Circuit | Damp crossover | 86.656 | 10 / 10 | 82.980 | -3.676 | 276.4 | 27.59 | 8.50 |
| Harbour Circuit | Heavy rain | 95.827 | 10 / 10 | 91.635 | -4.192 | 273.2 | 27.59 | 8.50 |

## Bounded multi-parameter setup recommendations

The second stage retains the three fastest wing pairs plus the reference pair and sweeps three values each for ride height, pressure, stiffness and brake bias. The final low-drag comparison is evaluated only for the best standard-aero candidate. We retain the original baseline and the wing-only candidates to keep the final result no worse than those actually tested. This is a staged grid search, **not** an exhaustive joint search.

| Circuit | Scenario | FW / RW | Ride (mm) | Pressure (psi) | Stiffness /10 | Front bias % | Aero mode | Best lap (s) | Delta vs baseline (s) |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|
| Velocity Park | Dry race | 4 / 2 | 39 | 23 | 5.5 | 56 | low-drag | 77.579 | -2.185 |
| Velocity Park | Qualifying | 4 / 2 | 39 | 23 | 5.5 | 56 | low-drag | 74.794 | -2.219 |
| Velocity Park | Heavy-fuel stint | 4 / 2 | 39 | 23 | 5.5 | 56 | low-drag | 81.435 | -2.122 |
| Velocity Park | Damp crossover | 6 / 4 | 39 | 23 | 3.5 | 54.5 | low-drag | 83.851 | -2.223 |
| Velocity Park | Heavy rain | 8 / 6 | 39 | 23 | 3.5 | 54.5 | low-drag | 88.994 | -2.448 |
| Apex International | Dry race | 10 / 10 | 39 | 23 | 5.5 | 56 | low-drag | 82.223 | -3.196 |
| Apex International | Qualifying | 10 / 10 | 39 | 23 | 5.5 | 56 | low-drag | 78.805 | -2.948 |
| Apex International | Heavy-fuel stint | 10 / 10 | 39 | 23 | 5.5 | 56 | low-drag | 87.190 | -3.378 |
| Apex International | Damp crossover | 10 / 10 | 39 | 23 | 3.5 | 54.5 | low-drag | 91.180 | -4.484 |
| Apex International | Heavy rain | 10 / 10 | 39 | 23 | 3.5 | 54.5 | low-drag | 99.221 | -5.218 |
| Harbour Circuit | Dry race | 10 / 10 | 39 | 23 | 5.5 | 56 | low-drag | 72.284 | -3.412 |
| Harbour Circuit | Qualifying | 10 / 10 | 39 | 23 | 5.5 | 56 | low-drag | 68.973 | -3.236 |
| Harbour Circuit | Heavy-fuel stint | 10 / 10 | 39 | 23 | 5.5 | 56 | low-drag | 77.068 | -3.568 |
| Harbour Circuit | Damp crossover | 10 / 10 | 39 | 23 | 3.5 | 54.5 | low-drag | 81.812 | -4.844 |
| Harbour Circuit | Heavy rain | 10 / 10 | 39 | 23 | 3.5 | 54.5 | low-drag | 90.499 | -5.328 |

## Compound-only sensitivity

The tyre study switches only compound while maintaining **the same wing, mechanical setup, tyre age, fuel, weather and power** from the baseline. The fastest estimated compound may not be the same as the scenario baseline. It is not a tyre strategy forecast across stints, and no additional combined optimum is claimed.

| Circuit | Scenario | Baseline compound | Best tested compound | Lap (s) | Delta (s) |
|---|---|---|---|---:|---:|
| Velocity Park | Dry race | medium | soft | 78.906 | -0.858 |
| Velocity Park | Qualifying | soft | soft | 77.013 | 0.000 |
| Velocity Park | Heavy-fuel stint | hard | soft | 81.956 | -1.601 |
| Velocity Park | Damp crossover | intermediate | intermediate | 86.075 | 0.000 |
| Velocity Park | Heavy rain | wet | wet | 91.442 | 0.000 |
| Apex International | Dry race | medium | soft | 84.026 | -1.393 |
| Apex International | Qualifying | soft | soft | 81.753 | 0.000 |
| Apex International | Heavy-fuel stint | hard | soft | 88.004 | -2.564 |
| Apex International | Damp crossover | intermediate | intermediate | 95.664 | 0.000 |
| Apex International | Heavy rain | wet | wet | 104.439 | 0.000 |
| Harbour Circuit | Dry race | medium | soft | 74.229 | -1.467 |
| Harbour Circuit | Qualifying | soft | soft | 72.209 | 0.000 |
| Harbour Circuit | Heavy-fuel stint | hard | soft | 77.915 | -2.721 |
| Harbour Circuit | Damp crossover | intermediate | intermediate | 86.656 | 0.000 |
| Harbour Circuit | Heavy rain | wet | wet | 95.827 | 0.000 |

## Engineering interpretation and example test procedure

- **Velocity Park / dry:** wing-only 4/2 achieved 79.324 s versus 79.764 s at reference; top speed 331.0 km/h and estimated drag 5.38 kN at 300 km/h. Tuning the additional controls yielded 77.579 s in the bounded grid.
- **Apex International / dry:** wing-only 10/10 achieved 83.652 s versus 85.419 s at reference; top speed 284.2 km/h and estimated drag 8.50 kN at 300 km/h. Tuning the additional controls yielded 82.223 s in the bounded grid.
- **Harbour Circuit / dry:** wing-only 10/10 achieved 73.113 s versus 75.696 s at reference; top speed 280.9 km/h and estimated drag 8.50 kN at 300 km/h. Tuning the additional controls yielded 72.284 s in the bounded grid.
- In this model, some technical-circuit optima land at the maximum tested wing setting (10/10). A boundary result means the searched model is still rewarding extra load at that point; it is a reason to refine the aero/load-sensitivity model or extend a physically validated range, not a reason to assume maximum wing is correct for a real car.
- Soft tyres winning a compound-only test during a dry heavy-fuel scenario does **not** mean softs are the best race stint choice: this is one flying lap at a fixed tyre age. A multi-lap degradation/strategy study would be needed to compare total stint or race time.
- The low-drag mode is deliberately illustrative. A model result in favor of it is not evidence that a specific 2026 regulation-compliant aero mechanism or Mercedes configuration will improve performance.
- To reproduce a row: choose the named virtual circuit, select or enter the fixed scenario conditions above, set the baseline, enter the proposed wing and mechanical levels, and run the lap. Compare sector times and the full speed-distance trace before saving. The summary CSV and JSON contain exact baseline and result values; displayed three-decimal rounding can cause small differences.
- A high lap-time gain in a model should trigger checks of assumptions and constraints, especially ride-height and tyre/load curves. It does not mean the change would gain that time on a real car.
- Comfort, tyre thermal evolution, wind, dynamic ride height, safety, tyre/power-unit regulations and multi-lap reliability are not modeled. Real car constraints, private data and calibration are needed before a track decision. Never infer a setup recommendation for actual Mercedes hardware.

## Reproducibility and files

From the project root, run `npm run analyze` (or `node scripts/analyze_setups.mjs`). No database or network is required for deterministic analysis. The script rewrites the report, charts and data with the current model version.

- [setup_study.json](setup_study.json): machine-readable baseline, wing winner, final tuned winner and compound-only winner.
- [wing_grid.csv](wing_grid.csv): all 375 wing trials.
- [mechanical_grid.csv](mechanical_grid.csv): all 4875 additional tests including one illustrative low-drag comparison per scenario.
- [tyre_trials.csv](tyre_trials.csv): all 75 compound-only comparisons.
- [dry-wing-heatmap.svg](dry-wing-heatmap.svg), [scenario-gains.svg](scenario-gains.svg): generated independent scales and modeled gains.

Each row includes the exact input parameters, lap/sector times, top speed, peak lateral load, load/drag at 300 km/h and estimated drag energy. The full simulator and automated validation are documented in the [README](../README.md), [model assumptions](../MODEL.md), and [validation report](../VALIDATION.md).
