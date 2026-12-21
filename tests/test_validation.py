"""API contract and route behavior without a database connection."""
import copy
import json
import subprocess
import unittest
from uuid import uuid4
from datetime import datetime,timezone
from pydantic import ValidationError
from backend.main import RunCreate
from fastapi.testclient import TestClient
from backend.main import app

class Contract(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        r=json.loads(subprocess.check_output(["node","--input-type=module","-e","import {simulate,DEFAULT} from './dist/model.mjs';process.stdout.write(JSON.stringify(simulate('apex',DEFAULT)))"],text=True))
        cls.p={"id":str(uuid4()),"created_at":datetime.now(timezone.utc).isoformat(),"circuit":"apex","setup":r["setup"],"lap_time":r["lapTime"],"reference_lap":r["lapTime"],"model_version":r["version"],"points":r["points"]}
    def trial(self):return copy.deepcopy(self.p)
    def test_model_contract(self):
        p=RunCreate.model_validate(self.trial())
        self.assertEqual(len(p.points),541)
        self.assertEqual(p.points[0].time,0)
    def test_rejects_unordered_samples(self):
        p=self.trial();p["points"][2]["time"]=0
        with self.assertRaises(ValidationError):RunCreate.model_validate(p)
    def test_rejects_negative_speed(self):
        p=self.trial();p["points"][0]["speed"]=-10
        with self.assertRaises(ValidationError):RunCreate.model_validate(p)
    def test_rejects_out_of_range_setup(self):
        p=self.trial();p["setup"]["fuel"]=1000
        with self.assertRaises(ValidationError):RunCreate.model_validate(p)
    def test_rejects_nonfinite_input(self):
        p=self.trial();p["points"][2]["speed"]=float("inf")
        with self.assertRaises(ValidationError):RunCreate.model_validate(p)
    def test_rejects_conflicting_controls(self):
        p=self.trial();p["points"][0]["throttle"]=1;p["points"][0]["brake"]=1
        with self.assertRaises(ValidationError):RunCreate.model_validate(p)
    def test_rejects_invalid_lap_end(self):
        p=self.trial();p["lap_time"]=1
        with self.assertRaises(ValidationError):RunCreate.model_validate(p)
    def test_api_serves_frontend_without_backend(self):
        # No lifespan startup here: static route and validation do not require a database.
        c=TestClient(app);self.assertEqual(c.get("/").status_code,200);self.assertEqual(c.get("/model.mjs").status_code,200)
        p=self.trial();p["setup"]["fuel"]=1000;self.assertEqual(c.post("/api/runs",json=p).status_code,422)


class RequestLimit(unittest.TestCase):
    def test_declared_oversize_rejected_before_json_parse(self):
        c=TestClient(app)
        r=c.post("/api/runs",content=b"{}",headers={"Content-Length":str(2*1024*1024+1),"Content-Type":"application/json"})
        self.assertEqual(r.status_code,413)

    def test_chunked_body_is_also_bounded(self):
        c=TestClient(app)
        def stream():
            for _ in range(3):
                yield b"x"*(1024*1024)
        r=c.post("/api/runs",content=stream(),headers={"Content-Type":"application/json"})
        self.assertEqual(r.status_code,413)

    def test_valid_size_validation_unchanged(self):
        c=TestClient(app)
        r=c.post("/api/runs",json={"invalid":"contract"})
        self.assertEqual(r.status_code,422)
