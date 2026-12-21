"""Download one named historical lap from the public OpenF1 archive and provenance."""
from urllib.parse import urlencode
from urllib.request import Request,urlopen
from datetime import datetime,timedelta,timezone
from pathlib import Path
import json
ROOT=Path(__file__).resolve().parents[1]
def fetch(endpoint,params):
    url="https://api.openf1.org/v1/"+endpoint+"?"+urlencode(params)
    with urlopen(Request(url,headers={"User-Agent":"ApexLab educational portfolio archive fetch/1.0"}),timeout=30) as r:
        return json.load(r),url
laps,lap_url=fetch("laps",[("session_key",9554),("driver_number",44)])
lap=next(x for x in laps if x["lap_number"]==24)
start=datetime.fromisoformat(lap["date_start"])
end=start+timedelta(seconds=lap["lap_duration"])
params=[("session_key",9554),("driver_number",44),("date>",start.isoformat()),("date<",end.isoformat())]
car,car_url=fetch("car_data",params)
loc,loc_url=fetch("location",params)
def relative(v):return (datetime.fromisoformat(v)-start).total_seconds()
car=sorted([{"time":relative(x["date"]),"speed":x["speed"],"throttle":x["throttle"],"brake":x["brake"],"rpm":x["rpm"],"gear":x["n_gear"]} for x in car],key=lambda p:p["time"])
loc=sorted([{"time":relative(x["date"]),"x":x["x"],"y":x["y"]} for x in loc],key=lambda p:p["time"])
if len(car)<100 or len(loc)<100:raise RuntimeError("Historical feed not complete enough to use")
ref={"source":"OpenF1 public historical API, unofficial F1 data","driver":"Lewis Hamilton","team":"Mercedes","car":"W15","session":"2024 British Grand Prix qualifying","session_key":9554,"driver_number":44,"lap_number":24,"lap_duration":lap["lap_duration"],"sectors":[lap["duration_sector_1"],lap["duration_sector_2"],lap["duration_sector_3"]],"date_start":lap["date_start"],"retrieved_utc":datetime.now(timezone.utc).isoformat(),"urls":[lap_url,car_url,loc_url],"telemetry":car,"location":loc}
(ROOT/"dist"/"assets"/"silverstone-hamilton.json").write_text(json.dumps(ref,separators=(",",":")))
print("Historical lap",ref["lap_duration"],"seconds; car samples",len(car),"location samples",len(loc),"peak recorded",max(x["speed"] for x in car),"km/h")
