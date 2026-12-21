import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { simulate, DEFAULT } from '../dist/model.mjs';
const db = new PGlite();
const run=simulate('apex',DEFAULT);
const schema=await readFile(new URL('../db/schema.sql',import.meta.url),'utf8');
await db.exec(schema);
const insertRun=(id)=>db.query('INSERT INTO runs(id,circuit,model_version,setup,lap_time,reference_lap,sample_count) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,run.circuit,run.version,JSON.stringify(run.setup),run.lapTime,run.lapTime,run.points.length]);
function params(id,p){return [id,p.i,p.distance,p.time,p.speed,p.throttle,p.brake,p.lateralG,p.longitudinalG,p.downforce,p.drag,p.sector]}
const sql='INSERT INTO telemetry_samples(run_id,seq,distance,elapsed_s,speed_kmh,throttle,brake,lateral_g,longitudinal_g,downforce_n,drag_n,sector) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)';
test('PostgreSQL schema: transaction persists all simulated samples and reads in timestamp order',async()=>{
 const id=randomUUID();
 await db.transaction(async tx=>{await tx.query('INSERT INTO runs(id,circuit,model_version,setup,lap_time,reference_lap,sample_count) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,run.circuit,run.version,JSON.stringify(run.setup),run.lapTime,run.lapTime,run.points.length]);const tuples=[],values=[];
 for(const p of run.points){let offset=values.length;values.push(...params(id,p));tuples.push('('+Array.from({length:12},(_,j)=>'$'+(offset+j+1)).join(',')+')')}
 await tx.query(sql.split(' VALUES')[0]+' VALUES '+tuples.join(','),values);
 });
 const res=await db.query('SELECT seq,elapsed_s,speed_kmh FROM telemetry_samples WHERE run_id=$1 ORDER BY seq',[id]);assert.equal(res.rows.length,run.points.length);assert.equal(res.rows[17].speed_kmh,run.points[17].speed);assert.equal(res.rows.at(-1).seq,run.points.length-1);
});
test('PostgreSQL constraints reject duplicates, invalid telemetry and orphaned samples',async()=>{
 const id=randomUUID();await insertRun(id);await db.query(sql,params(id,run.points[0]));
 await assert.rejects(db.query(sql,params(id,run.points[0])));
 await assert.rejects(db.query(sql,params(id,{...run.points[1],speed:500})));
 await assert.rejects(db.query(sql,params(randomUUID(),run.points[1])));
});
test('PostgreSQL transaction rollback prevents orphan run on invalid sample',async()=>{
 const id=randomUUID();
 await assert.rejects(db.transaction(async tx=>{await tx.query('INSERT INTO runs(id,circuit,model_version,setup,lap_time,reference_lap,sample_count) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,run.circuit,run.version,JSON.stringify(run.setup),run.lapTime,run.lapTime,run.points.length]);await tx.query(sql,params(id,{...run.points[0],speed:500}));}));
 const rows=await db.query('SELECT id FROM runs WHERE id=$1',[id]);assert.equal(rows.rows.length,0);
});
test('PostgreSQL migration is idempotent and run deletion cascades',async()=>{await db.exec(schema);const id=randomUUID();await insertRun(id);await db.query(sql,params(id,run.points[0]));await db.query('DELETE FROM runs WHERE id=$1',[id]);assert.equal((await db.query('SELECT seq FROM telemetry_samples WHERE run_id=$1',[id])).rows.length,0)});
test.after(async()=>db.close());
