"""Integration tests against an actual temporary PostgreSQL server, using pgserver for local tests."""
import copy
import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from uuid import uuid4
from datetime import datetime,timezone
from fastapi.testclient import TestClient
import psycopg

ROOT=Path(__file__).resolve().parents[1]

class Integration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.directory=None
        cls.server=None
        dsn=os.getenv("DATABASE_URL")
        if not dsn:
            from pgserver import get_server
            cls.directory=tempfile.TemporaryDirectory(prefix="apexlab-pg-")
            cls.server=get_server(cls.directory.name,cleanup_mode="stop")
            dsn=cls.server.get_uri("postgres")
            os.environ["DATABASE_URL"]=dsn
        from backend.main import app
        cls.client=TestClient(app).__enter__()
        raw=subprocess.check_output(["node","--input-type=module","-e","import {simulate,DEFAULT} from './dist/model.mjs';process.stdout.write(JSON.stringify(simulate('apex',DEFAULT)))"],cwd=ROOT,text=True)
        run=json.loads(raw)
        cls.payload={"id":str(uuid4()),"created_at":datetime.now(timezone.utc).isoformat(),"circuit":"apex","setup":run["setup"],"lap_time":run["lapTime"],"reference_lap":run["lapTime"],"model_version":run["version"],"points":run["points"]}
        cls.dsn=dsn

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None,None,None)
        if cls.server: cls.server.cleanup()
        if cls.directory: cls.directory.cleanup()

    def new_payload(self):
        a=copy.deepcopy(self.payload)
        a["id"]=str(uuid4())
        return a

    def test_health_and_persist_roundtrip(self):
        c=self.client
        self.assertEqual(c.get("/api/health").json()["database"],"postgresql")
        p=self.new_payload()
        res=c.post("/api/runs",json=p)
        self.assertEqual(res.status_code,201,res.text)
        self.assertEqual(res.json()["sample_count"],len(p["points"]))
        self.assertEqual(c.get("/api/runs/"+p["id"]).json()["source"],"synthetic_model")
        t=c.get("/api/runs/"+p["id"]+"/telemetry").json()
        self.assertEqual(len(t),len(p["points"]))
        self.assertEqual(t[17]["speed"],p["points"][17]["speed"])
        self.assertTrue(any(r["id"]==p["id"] for r in c.get("/api/runs").json()))
        with psycopg.connect(self.dsn) as conn:
            self.assertEqual(conn.execute("SELECT count(*) FROM telemetry_samples WHERE run_id=%s",(p["id"],)).fetchone()[0],len(t))

    def test_duplicate_id_conflict_does_not_duplicate_telemetry(self):
        p=self.new_payload()
        self.assertEqual(self.client.post("/api/runs",json=p).status_code,201)
        self.assertEqual(self.client.post("/api/runs",json=p).status_code,409)
        self.assertEqual(len(self.client.get("/api/runs/"+p["id"]+"/telemetry").json()),len(p["points"]))

    def test_malformed_series_rejected(self):
        p=self.new_payload()
        p["points"][1]["time"]=p["points"][0]["time"]
        self.assertEqual(self.client.post("/api/runs",json=p).status_code,422)
        self.assertEqual(self.client.get("/api/runs/"+p["id"]).status_code,404)

    def test_invalid_setup_rejected(self):
        p=self.new_payload()
        p["setup"]["fuel"]=1000
        self.assertEqual(self.client.post("/api/runs",json=p).status_code,422)

    def test_unknown_run_404(self):
        self.assertEqual(self.client.get("/api/runs/"+str(uuid4())+"/telemetry").status_code,404)

    def test_websocket_streams_persisted_points(self):
        p=self.new_payload()
        self.assertEqual(self.client.post("/api/runs",json=p).status_code,201)
        with self.client.websocket_connect("/api/replay/"+p["id"]+"?rate=8") as ws:
            self.assertEqual(ws.receive_json()["kind"],"start")
            for i in range(4):
                m=ws.receive_json()
                self.assertEqual(m["i"],i)
                self.assertEqual(m["speed"],p["points"][i]["speed"])

    def test_websocket_invalid_rate(self):
        with self.client.websocket_connect("/api/replay/"+str(uuid4())+"?rate=99") as ws:
            self.assertEqual(ws.receive_json()["kind"],"error")

    def test_frontend_served(self):
        res=self.client.get("/")
        self.assertEqual(res.status_code,200)
        self.assertIn("ApexLab",res.text)
        self.assertEqual(self.client.get("/model.mjs").status_code,200)
if __name__=="__main__":
    unittest.main()
