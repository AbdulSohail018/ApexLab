# ApexLab — Race Engineering Simulator

A virtual race-engineering workstation for testing the trade-offs between aerodynamic load, drag, mechanical grip, tyres, fuel, weather and lap time. A deterministic, inspectable **educational model**, not team proprietary software or a calibrated F1 digital twin.

## Experience
- Orbit a detailed, original Mercedes-inspired open-wheel car in a 3D studio. Front/rear wing flaps and ride height respond to the setup; live arrows visualize estimated front/rear downforce and drag.
- Adjust 13 controls across aero, mechanical, tyre/powertrain, and track-condition groups. Switch between three fictional tracks and five setup presets.
- Compare a candidate and a configurable reference on a flying lap: time and sector deltas, top speed, forces, tyre wear, and six distance-aligned telemetry channels.
- Play, pause, scrub, and compare animated cars. Run a 25-combination wing sweep, apply a candidate, and save or export results as CSV/JSON.
- A separate **recorded reference** replays Lewis Hamilton's 2024 British GP qualifying lap 24 (85.990 s, 333 car samples, 329 location samples). The 2024 Mercedes W15 photograph is a real reference. Neither the historical data nor photo is used as proprietary CAD/CFD calibration.

## Stack and architecture

```mermaid
flowchart LR
  A[Browser garage controls] --> B[Deterministic lap physics engine / ES modules]
  B --> C[Three.js 3D, SVG track and Canvas telemetry]
  B --> D[Reference comparison and 25-run sweep]
  B --> E[FastAPI validation and REST]
  E --> F[(PostgreSQL 16: runs + ordered telemetry)]
  F --> G[WebSocket timestamped replay]
  G --> C
  H[Versioned OpenF1 historical JSON] --> I[Separate recorded-lap viewer]
```

The zero-install hosted preview executes calculations in the browser and uses **browser-local run history** only. For true server persistence, the full-stack edition runs a FastAPI API, PostgreSQL, transactional sample insertion, indexed telemetry and timestamp-paced WebSocket replay. No DuckDB. Data is explicitly separated: `source=synthetic_model` for simulated runs; the archived OpenF1 fixture has its own source metadata and player. The browser is not streaming an actual current Formula 1 session.

- Frontend: modern ES modules, Three.js/WebGL, SVG, Canvas, CSS, no runtime CDN requests; static assets available offline after loading.
- Backend: Python 3.12, FastAPI/Pydantic, psycopg 3, REST OpenAPI and WebSocket.
- Data: PostgreSQL relational runs/telemetry with JSONB setup, integrity constraints, FK cascade, composite indices, idempotent schema. Each run + samples saved in a single transaction.
- Operations: Docker Compose, one isolated Postgres volume, loopback-only app port, automated contract/model/schema tests and GitHub Actions workflow with a native PostgreSQL service.

## Repository map

| Component | File / directory | Responsibility |
|---|---|---|
| Physics + setup engine | `dist/model.mjs` | Circuit geometry, force model, tyre grip, closed-lap speed solver, sector deltas, sweep |
| Engineer workstation | `dist/index.html`, `dist/style.css`, `dist/app.mjs` | Responsive controls, reference, live playback, charts, run management and exports |
| 3D virtual studio | `dist/car3d.mjs`, `dist/vendor/` | Procedural open-wheel model, adjustable flaps, scaled force arrows, orbit camera |
| Recorded lap | `dist/historical.mjs`, `dist/assets/`, `scripts/fetch_reference.py` | Independent historical archive, timing chart, GPS trace and provenance |
| Service API | `backend/main.py` | Typed request validation, run queries, transactional writes and WebSocket streaming |
| Schema | `db/schema.sql` | Ordered time-series samples and run metadata, constraints and indices |
| Deployment | `Dockerfile`, `compose.yaml` | Local full-stack environment with persistent PostgreSQL volume |
| Verification | `tests/`, `.github/workflows/ci.yml` | Model, archive, SQL, API contracts, native service tests and CI |

### Data flow and API

A setup change invokes the deterministic solver immediately. The candidate contains the model version, circuit, setup and ordered points. A reference uses the same circuit for a fair comparison. The simulated run is rendered on a map and telemetry chart; playback advances simulated elapsed time at 1×, 2×, 4× or 8×. Save sends all validated samples to the full-stack API in one request. PostgreSQL inserts metadata and samples transactionally, and a unique run ID prevents retries from duplicating telemetry. A saved run can be replayed from ordered rows through a WebSocket. This is **replay of stored simulation telemetry**, not external live racing data.

| Endpoint | Purpose |
|---|---|
| `GET /api/health` | Database connectivity and model version |
| `POST /api/runs` | Validate and persist one complete run + samples (201; duplicate ID 409) |
| `GET /api/runs` | List recent saved experiments |
| `GET /api/runs/{id}` | Retrieve run metadata |
| `GET /api/runs/{id}/telemetry` | Retrieve ordered telemetry |
| `WS /api/replay/{id}?rate=4` | Timestamp-paced sample stream, start/sample/done messages |

## Run locally
### Full stack (recommended)
Install Docker Desktop, unzip and open a terminal inside this directory:
```bash
docker compose up --build
```
Open **http://localhost:8000**. The status chip should read **POSTGRESQL CONNECTED**. Save a run; the history shows Load, Set ref. and DB replay. Swagger: http://localhost:8000/docs. Local demo is unauthenticated and must not be exposed to a public network without authentication, authorization, quotas and rate limiting. Run uploads have a 2 MiB body limit. See [SECURITY.md](SECURITY.md). Credentials in compose are local defaults only; set a strong URL-safe `POSTGRES_PASSWORD` before using persistent data. Docker Compose publishes to loopback, not all interfaces.

### Static preview
With Python installed:
```bash
python -m http.server 8000 --directory dist
```
Open http://localhost:8000. It runs without build dependencies; saved experiments are local to the browser, and DB replay is unavailable. Do not open index.html as a file URL (ES modules and recorded fixture require HTTP).

## Try these scenarios
1. **Balanced technical track:** leave the reference at Balanced; choose High DF. Model estimate changes from 1:25.419 to 1:23.934 while top speed falls. Inspect the force display and sector deltas.
2. **High-speed test:** change to Velocity Park and compare Balanced, Low drag and High DF. Drag reduction helps top speed; high drag can lose more time than added grip saves.
3. **Wet test:** increase surface wetness on a dry compound. Change to wet tyres and examine time and corner load. Check that wet conditions are still slower than a comparable dry run.
4. **Fuel and tyre state:** compare fresh softs + qualifying fuel against a heavy-fuel and aged-tyre run. Do not change more than one variable when isolating a cause.
5. **Sweep:** test 25 wing pairs and apply the best combination. The grid is a bounded sensitivity exercise, not a proven global optimum.
6. **Recorded reference:** scroll to Silverstone, play/scrub the independently archived lap and observe speed, throttle, brake, gear and RPM. The data is recorded, not a live API feed.
7. **Storage:** in full-stack mode, save a candidate and replay its persisted telemetry; export CSV and JSON. Compare the result after starting the app again.

### Model fundamentals
At speed `v`, dynamic pressure is `q = 0.5 * air_density * v²`. Aerodynamic load = `q * effective_downforce_area`, drag = `q * effective_drag_area`. Coefficients vary heuristically with wing settings and ride height. Mass = nominal 800 kg + start-of-lap fuel. Tyre grip depends on compound, pressure, track temperature, wetness, wear, suspension and load sensitivity. The lateral speed constraint is `m*v²*curvature <= available lateral grip`; the solver reserves remaining friction capacity for acceleration/braking. It uses repeated forward/backward passes on a closed path, with acceleration bounded by available power, traction and drag, then integrates segment times. Units are SI internally. See [MODEL.md](MODEL.md) for method and omissions.

## Validation
```bash
npm ci
npm run check
npm test
python -m pip install -r requirements-dev.txt
python -m unittest discover -s tests -p 'test_validation.py' -v
# With a running, isolated PostgreSQL test database:
# Set DATABASE_URL to the test server DSN.
python -m unittest discover -s tests -p 'test_api.py' -v
```

The JavaScript suite exercises setup presets on three tracks, individual control boundaries, comparisons, repeatability, 75 total sweep cases, data exports, archived telemetry integrity and SQL execution against an in-process PostgreSQL engine (PGlite). Python validates request contracts and static delivery. Native PostgreSQL/FastAPI integration methods are included; the current development environment blocked a local Postgres socket, so the standalone native server suite could not be executed there. CI is configured to run it against a real PostgreSQL 16 service. See [VALIDATION.md](VALIDATION.md) for the actual observed validation; do not claim unrun tests or throughput.

### Test case evidence (calculated seconds, fictional tracks)

| Track | Balanced | Low drag | High downforce | Qualifying | Wet |
|---|---:|---:|---:|---:|---:|
| Velocity Park | 79.76 | 77.65 | 80.77 | 77.01 | 91.90 |
| Apex International | 85.42 | 86.20 | 83.93 | 81.75 | 105.05 |
| Harbour Circuit | 75.70 | 77.61 | 73.70 | 72.21 | 96.37 |

Observed: low drag was faster than high downforce on Velocity; high downforce was faster on Harbour; additional fuel slowed the same setup; worn softs lost pace; correct wet tyres helped in heavy rain. These are model-sensitivity checks, not proof of real track prediction accuracy.

**Observed automated suite:** 48/48 JavaScript tests passed (40 model, 2 historical integrity, 4 PostgreSQL SQL-engine tests, 2 analysis integrity/reproduction tests); 11/11 Python contract and upload-boundary tests passed. Native networked PostgreSQL integration suite is included but was blocked locally by unavailable socket access. The CI job is configured to test it using PostgreSQL 16. Manual browser checks verified setup changes, force readout, 25 wing pairs, save, live playback and actual historical replay. No claim of live-team data or production readiness.

## Reproducible engineering setup analysis

Read the [**setup analysis report**](analysis/SETUP_ANALYSIS.md) for a controlled study across 15 circuit/condition combinations, with wing-pair heatmaps, bounded multi-parameter recommendations, individual compound comparisons, baseline/candidate deltas and caveats. The report is generated from the same physics engine as the interactive application, not hand-entered results. Machine-readable evidence: [wing grid](analysis/wing_grid.csv), [mechanical grid](analysis/mechanical_grid.csv), [compound trials](analysis/tyre_trials.csv), [summary JSON](analysis/setup_study.json).

Rebuild the report and figures with `npm run analyze`. No network or database is needed. It evaluates 5,325 generated trial rows; the primary search is bounded, environmental inputs are held fixed and no real-world recommendation is claimed.

## Sources and credits
- OpenF1 public historical archive: https://openf1.org/docs/ . The bundled fixture includes endpoint URLs, session/driver/lap identifiers, provenance and acquisition timestamp. Refresh this exact lap with `python scripts/fetch_reference.py` when the public API is accessible. Live OpenF1 requires a paid subscription; no credentials or live connection are assumed. All Formula 1, team and driver names are descriptive; no affiliation or endorsement.
- Actual W15 photo: [2024 British Grand Prix, Hamilton (4)](https://commons.wikimedia.org/wiki/File:2024_British_Grand_Prix,_Hamilton_(4).jpg), Jen Ross, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/), resized to 960px. Photo and its license are independent of project code.
- Three.js vendored local distribution with MIT license in `dist/vendor/THREE-LICENSE.txt`. PGlite dev dependency is used only in tests. See upstream licenses. The original model is not manufacturer geometry.

**Limitations:** this is a simplified open-wheel quasi-steady model and a software engineering project. Do not use it for real vehicle setup, driver safety, car control or race decisions; coefficients are assumed, no wind tunnel/CFD calibration or real F1 vehicle configuration is available.
