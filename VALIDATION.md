# Validation report (studio 1.1, physics model 1.0)

## Observed tests in development
- Model suite: **40 tests passed**, covering 15 track/preset combinations, sweep ranking across three tracks (75 combinations), geometry, fuel/tyre/wetness trends, wing/drag tradeoff, 11 numeric control bounds, deterministic repeatability, invalid inputs and exports.
- PostgreSQL schema suite: **4 tests passed** using PGlite, the WebAssembly PostgreSQL engine: one complete 541-sample transaction, ordering, duplicate/foreign-key/range constraints, rollback and cascade/idempotent migration. This is real PostgreSQL SQL-engine validation, not a networked PostgreSQL service test.
- Archive data suite: **2 tests passed**; validates recorded session/driver/lap identifiers, 333 car and 329 location samples, lap duration 85.990 seconds, timestamps within the window and speed validity.
- Setup-analysis suite: **2 tests passed**, checking 5,325 generated trial rows across 15 conditions against the CSV files, and independently rerunning every final recommended setup from its reported parameters.
- API contract and ingestion boundaries: **11 tests passed** on Pydantic inputs and HTTP request validation, including invalid setup, invalid lap end, unordered samples, nonfinite values, conflicting controls, frontend served, valid contract, and oversized declared/chunked bodies.
- Manual browser QA: preset changed 1:25.419 to 1:23.934; 25 selectable sweep results; saved run appeared; play/pause; 3D viewport rendered; high-DF setting changed model downforce at start from 6.53 to 9.49 kN; real photo loaded (960 px); recorded playback started, scrubbed to lap end, and exposed actual speed/gear/controls. Camera reset verified. Model assumptions and storage mode visible.

## Test coverage limits
Native temporary PostgreSQL service could not launch because the environment denied a local UNIX socket. The actual FastAPI/PostgreSQL network integration test suite and Docker stack are present but were **not run successfully** in this environment. GitHub CI is configured to execute that suite against a PostgreSQL 16 service. Do not claim a passed native integration test or measured production throughput. Browser QA occurred in the static preview, not the database-connected full-stack mode. Finite test coverage does not mean every possible combination is tested; physics is not independently calibrated.

## Example calculated scenarios (not measured race-car performance)

| Circuit | Balanced | Low drag | High DF | Qualifying | Wet |
|---|---:|---:|---:|---:|---:|
| Velocity Park | 79.76s | 77.65s | 80.77s | 77.01s | 91.90s |
| Apex International | 85.42s | 86.20s | 83.93s | 81.75s | 105.05s |
| Harbour Circuit | 75.70s | 77.61s | 73.70s | 72.21s | 96.37s |

All are estimates on fictional tracks. Recorded Silverstone reference is separate.
