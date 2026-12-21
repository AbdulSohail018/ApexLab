"""FastAPI + PostgreSQL: ACID run persistence and ordered WebSocket replay."""
from __future__ import annotations
import asyncio
import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal
from uuid import UUID
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from starlette.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, FiniteFloat, Field, model_validator
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://apex:apex@localhost:5432/apexlab")
VERSION = "1.0.0"

class Setup(BaseModel):
    model_config = ConfigDict(extra="forbid")
    frontWing: FiniteFloat = Field(ge=1,le=10)
    rearWing: FiniteFloat = Field(ge=1,le=10)
    rideHeight: FiniteFloat = Field(ge=28,le=65)
    brakeBias: FiniteFloat = Field(ge=50,le=62)
    pressure: FiniteFloat = Field(ge=20,le=27)
    stiffness: FiniteFloat = Field(ge=1,le=10)
    fuel: FiniteFloat = Field(ge=5,le=105)
    compound: Literal["soft","medium","hard","intermediate","wet"]
    tyreAge: FiniteFloat = Field(ge=0,le=35)
    temperature: FiniteFloat = Field(ge=10,le=55)
    wetness: FiniteFloat = Field(ge=0,le=1)
    power: FiniteFloat = Field(ge=75,le=105)
    aeroMode: Literal["standard","low-drag"]

class Sample(BaseModel):
    model_config = ConfigDict(extra="forbid")
    i: int = Field(ge=0)
    distance: FiniteFloat = Field(ge=0,le=7000)
    time: FiniteFloat = Field(ge=0,lt=600)
    speed: FiniteFloat = Field(ge=0,le=400)
    throttle: FiniteFloat = Field(ge=0,le=1)
    brake: FiniteFloat = Field(ge=0,le=1)
    lateralG: FiniteFloat = Field(ge=0,le=15)
    longitudinalG: FiniteFloat = Field(ge=-15,le=15)
    downforce: FiniteFloat = Field(ge=0,le=100000)
    drag: FiniteFloat = Field(ge=0,le=50000)
    util: FiniteFloat = Field(ge=0,le=1.5)
    curvature: FiniteFloat = Field(ge=0,le=.05)
    sector: Literal[1,2,3]
    x: FiniteFloat
    y: FiniteFloat

class RunCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: UUID
    created_at: datetime
    circuit: Literal["velocity","apex","harbour"]
    setup: Setup
    lap_time: FiniteFloat = Field(gt=0,lt=600)
    reference_lap: FiniteFloat = Field(gt=0,lt=600)
    model_version: Literal["1.0.0"]
    points: list[Sample] = Field(min_length=100,max_length=1500)

    @model_validator(mode="after")
    def check_series(self):
        points = self.points
        if points[0].time != 0 or points[0].distance != 0:
            raise ValueError("first sample must start at zero")
        if self.lap_time <= points[-1].time:
            raise ValueError("lap must end after the final start sample")
        for i,p in enumerate(points):
            if p.i != i or (i and (p.distance <= points[i-1].distance or p.time <= points[i-1].time)):
                raise ValueError("samples must be sequential with strictly increasing time and distance")
            if p.throttle > .01 and p.brake > .01:
                raise ValueError("simulator cannot apply throttle and brake simultaneously")
        return self

def db():
    return psycopg.connect(DATABASE_URL, row_factory=dict_row, connect_timeout=4)

def init_schema():
    with db() as conn:
        conn.execute((ROOT/"db"/"schema.sql").read_text())

# Apply checked-in migration at service startup for the local demo.
@asynccontextmanager
async def lifespan(app):
    await asyncio.to_thread(init_schema)
    yield

class RunBodyLimitMiddleware:
    """Bound the single run upload before JSON decoding, including chunked uploads."""

    def __init__(self, app, max_bytes=2 * 1024 * 1024):
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST" or scope["path"] != "/api/runs":
            await self.app(scope, receive, send)
            return
        headers = dict(scope.get("headers", []))
        size = headers.get(b"content-length")
        if size is not None:
            try:
                claimed = int(size)
                if claimed < 0:
                    raise ValueError
            except ValueError:
                await JSONResponse({"detail": "Invalid Content-Length"}, status_code=400)(scope, receive, send)
                return
            if claimed > self.max_bytes:
                await JSONResponse({"detail": "Run upload exceeds 2 MiB"}, status_code=413)(scope, receive, send)
                return

        chunks = []
        observed = 0
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            chunk = message.get("body", b"")
            observed += len(chunk)
            if observed > self.max_bytes:
                await JSONResponse({"detail": "Run upload exceeds 2 MiB"}, status_code=413)(scope, receive, send)
                return
            chunks.append(chunk)
            if not message.get("more_body", False):
                break

        buffered = b"".join(chunks)
        delivered = False

        async def replay_receive():
            nonlocal delivered
            if not delivered:
                delivered = True
                return {"type": "http.request", "body": buffered, "more_body": False}
            return await receive()

        await self.app(scope, replay_receive, send)


app=FastAPI(title="ApexLab Race Engineering API",version=VERSION,lifespan=lifespan)
app.add_middleware(RunBodyLimitMiddleware)
RUN_FIELDS="id, created_at, circuit, model_version, setup, lap_time, reference_lap, sample_count, source"
@app.get("/api/health")
def health():
    try:
        with db() as conn:
            conn.execute("SELECT 1").fetchone()
        return {"ready": True, "database":"postgresql","model_version":VERSION}
    except psycopg.Error:
        raise HTTPException(503,"PostgreSQL unavailable")

@app.get("/api/runs")
def list_runs(limit: int=60):
    limit=max(1,min(limit,100))
    with db() as conn:
        return conn.execute("SELECT "+RUN_FIELDS+" FROM runs ORDER BY created_at DESC LIMIT %s",(limit,)).fetchall()

@app.post("/api/runs",status_code=201)
def save_run(run: RunCreate):
    try:
        with db() as conn:
            # A single transaction: a rejected telemetry series never leaves an empty run.
            row=conn.execute(
               "INSERT INTO runs(id,created_at,circuit,model_version,setup,lap_time,reference_lap,sample_count) VALUES (%s,%s,%s,%s,%s,%s,%s,%s) RETURNING "+RUN_FIELDS,
               (run.id,datetime.now(timezone.utc),run.circuit,run.model_version,Jsonb(run.setup.model_dump()),run.lap_time,run.reference_lap,len(run.points))).fetchone()
            with conn.cursor() as cur:
                cur.executemany(
                  "INSERT INTO telemetry_samples(run_id,seq,distance,elapsed_s,speed_kmh,throttle,brake,lateral_g,longitudinal_g,downforce_n,drag_n,sector) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
                  [(run.id,p.i,p.distance,p.time,p.speed,p.throttle,p.brake,p.lateralG,p.longitudinalG,p.downforce,p.drag,p.sector) for p in run.points])
        return row
    except psycopg.errors.UniqueViolation:
        raise HTTPException(409,"Run ID already exists")
    except psycopg.Error:
        raise HTTPException(503,"Database write failed; no run persisted")

@app.get("/api/runs/{run_id}")
def get_run(run_id: UUID):
    with db() as conn:
        row=conn.execute("SELECT "+RUN_FIELDS+" FROM runs WHERE id=%s",(run_id,)).fetchone()
        if not row:raise HTTPException(404,"Unknown run")
        return row

SAMPLES_SQL="""SELECT seq AS i, distance, elapsed_s AS time, speed_kmh AS speed,
 throttle, brake, lateral_g AS "lateralG", longitudinal_g AS "longitudinalG",
 downforce_n AS downforce, drag_n AS drag, sector
 FROM telemetry_samples WHERE run_id=%s ORDER BY seq"""

@app.get("/api/runs/{run_id}/telemetry")
def telemetry(run_id: UUID):
    with db() as conn:
        if not conn.execute("SELECT 1 FROM runs WHERE id=%s",(run_id,)).fetchone():raise HTTPException(404,"Unknown run")
        return conn.execute(SAMPLES_SQL,(run_id,)).fetchall()

@app.websocket("/api/replay/{run_id}")
async def replay(ws: WebSocket,run_id: UUID,rate: float=1):
    await ws.accept()
    try:
        if not 0.25<=rate<=8:
            await ws.send_json({"kind":"error","message":"Replay speed must be between 0.25x and 8x"})
            await ws.close(code=1008)
            return
        async with await psycopg.AsyncConnection.connect(DATABASE_URL,row_factory=dict_row,connect_timeout=4) as conn:
            cur=await conn.execute(SAMPLES_SQL,(run_id,))
            points=await cur.fetchall()
        if not points:
            await ws.send_json({"kind":"error","message":"Unknown run"})
            await ws.close(code=1008)
            return
        await ws.send_json({"kind":"start","source":"postgresql","count":len(points)})
        previous=points[0]["time"]
        for point in points:
            await asyncio.sleep(max(0.0,point["time"]-previous)/rate)
            await ws.send_json({"kind":"sample",**point})
            previous=point["time"]
        await ws.send_json({"kind":"done"})
        await ws.close()
    except WebSocketDisconnect:
        return
    except psycopg.Error:
        await ws.send_json({"kind":"error","message":"Database unavailable"})
        await ws.close(code=1011)

app.mount("/",StaticFiles(directory=ROOT/"dist",html=True),name="frontend")
