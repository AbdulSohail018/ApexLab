-- Migration 001: scenario runs and ordered simulated telemetry.
CREATE TABLE IF NOT EXISTS runs (
  id uuid PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now(),
  circuit text NOT NULL CHECK(circuit IN ('velocity','apex','harbour')),
  model_version text NOT NULL, setup jsonb NOT NULL CHECK(jsonb_typeof(setup)='object'),
  lap_time double precision NOT NULL CHECK(lap_time > 0 AND lap_time < 600),
  reference_lap double precision NOT NULL CHECK(reference_lap > 0 AND reference_lap < 600),
  sample_count int NOT NULL CHECK(sample_count BETWEEN 100 AND 1500),
  source text NOT NULL DEFAULT 'synthetic_model' CHECK(source='synthetic_model')
);
CREATE TABLE IF NOT EXISTS telemetry_samples (
  run_id uuid NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  seq int NOT NULL CHECK(seq >= 0), distance double precision NOT NULL CHECK(distance >= 0),
  elapsed_s double precision NOT NULL CHECK(elapsed_s >= 0),
  speed_kmh double precision NOT NULL CHECK(speed_kmh BETWEEN 0 AND 400),
  throttle double precision NOT NULL CHECK(throttle BETWEEN 0 AND 1),
  brake double precision NOT NULL CHECK(brake BETWEEN 0 AND 1),
  lateral_g double precision NOT NULL, longitudinal_g double precision NOT NULL,
  downforce_n double precision NOT NULL CHECK(downforce_n>=0),
  drag_n double precision NOT NULL CHECK(drag_n>=0),
  sector smallint NOT NULL CHECK(sector BETWEEN 1 AND 3),
  PRIMARY KEY(run_id,seq), UNIQUE(run_id,elapsed_s)
);
CREATE INDEX IF NOT EXISTS runs_recent ON runs(created_at DESC);
CREATE INDEX IF NOT EXISTS telemetry_time ON telemetry_samples(run_id,elapsed_s);
