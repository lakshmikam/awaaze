"""Awaaze API. SQLite transactions, opaque demo sessions, scoped access and audit history."""
import json
import os
import secrets
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Literal
from fastapi import FastAPI, Depends, HTTPException, Header
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from backend.agents import Orchestrator

app = FastAPI(title='Awaaze', version='1.0.0')
orchestrator = Orchestrator()
DB = os.getenv('AWAAZE_DB','awaaze.db')

def now(): return datetime.now(timezone.utc).isoformat()

@contextmanager
def db():
    conn = sqlite3.connect(DB, timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA foreign_keys=ON')
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally: conn.close()

def initialize():
    Path(DB).parent.mkdir(parents=True,exist_ok=True)
    with db() as c:
        c.executescript('''
        CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT,role TEXT,language TEXT);
        CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),expires TEXT);
        CREATE TABLE IF NOT EXISTS incidents(id TEXT PRIMARY KEY,reporter_id TEXT REFERENCES users(id),data TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS resources(id TEXT PRIMARY KEY,data TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS updates(id INTEGER PRIMARY KEY,incident_id TEXT REFERENCES incidents(id),user_id TEXT REFERENCES users(id),previous_status TEXT,new_status TEXT,description TEXT,created_at TEXT);
        CREATE TABLE IF NOT EXISTS confirmations(token TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),payload TEXT,expires TEXT);
        CREATE TABLE IF NOT EXISTS submissions(user_id TEXT,request_id TEXT,incident_id TEXT REFERENCES incidents(id),PRIMARY KEY(user_id,request_id));
        ''')
        c.execute("INSERT OR IGNORE INTO users VALUES ('demo-citizen','Aarav Shah','citizen','en-IN')")
        c.execute("INSERT OR IGNORE INTO users VALUES ('demo-responder','Meera Patil','responder','en-IN')")
        if not c.execute('SELECT 1 FROM incidents LIMIT 1').fetchone():
            seeds = [
                ('Flooding','Shanti Apartments near Kurla station, Mumbai',4,True,True,'pending_review','unverified'),
                ('Medical','Near Andheri station, Mumbai',1,True,None,'in_progress','verified'),
                ('Evacuation','Sion hospital road, Mumbai',8,None,True,'pending_review','verified'),
                ('Flooding','Mira Road near station, Mumbai',6,False,None,'pending_review','unverified'),
                ('Blocked route','Dadar station road, Mumbai',None,False,False,'resolved','verified'),
                ('Flooding','Near Kurla station, Shanti Apartments, Mumbai',4,True,True,'pending_review','unverified')]
            for n,(kind,loc,count,med,danger,status,verification) in enumerate(seeds,1):
                transcript=f'{count or "Unknown number of"} people affected by {kind.lower()} at {loc}.'
                if med: transcript += ' Medical assistance required.'
                data={'id':f'AS-{n:03d}','reporter_id':'demo-citizen','original_transcript':transcript,'incident_type':kind,'location':loc,'location_source':'user_reported','gps':None,'affected_count':count,'medical':med,'immediate_danger':danger,'language':'en-IN','status':status,'verification_status':verification,'suggested_priority':'urgent' if med or danger else 'standard','priority_reasons':['Fictional demo report; human assessment required'],'possible_duplicates':['AS-001'] if n==6 else [],'created_at':now(),'updated_at':now(),'simulated':True}
                c.execute('INSERT INTO incidents VALUES (?,?,?)',(data['id'],'demo-citizen',json.dumps(data)))
                c.execute('INSERT INTO updates(incident_id,user_id,previous_status,new_status,description,created_at) VALUES (?,?,?,?,?,?)',(data['id'],'demo-responder',None,status,'Fictional seeded incident. No real response dispatched.',now()))
            for rid,name,kind,available in [('R-01','Rescue volunteers','volunteers',12),('R-02','Medical response units','medical',3),('R-03','Inflatable rescue boats','boats',4),('R-04','Temporary shelter places','shelter',80)]:
                r={'id':rid,'name':name,'type':kind,'available':available,'associated_incident':None,'updated_at':now(),'simulated':True}
                c.execute('INSERT INTO resources VALUES (?,?)',(rid,json.dumps(r)))

initialize()

def auth(authorization: str = Header(default='')):
    token = authorization.removeprefix('Bearer ')
    with db() as c:
        row=c.execute('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?',(token,now())).fetchone()
    if not row: raise HTTPException(401,'Session expired. Please select a demo role again.')
    return dict(row)

def responder(user=Depends(auth)):
    if user['role']!='responder': raise HTTPException(403,'Responder permission required')
    return user

def all_incidents(c): return [json.loads(r['data']) for r in c.execute('SELECT data FROM incidents ORDER BY rowid DESC')]
def get_incident(c,iid,user):
    row=c.execute('SELECT * FROM incidents WHERE id=?',(iid,)).fetchone()
    if not row: raise HTTPException(404,'Incident not found')
    if user['role']=='citizen' and row['reporter_id']!=user['id']: raise HTTPException(403,'This report belongs to another citizen')
    return json.loads(row['data'])

class Login(BaseModel): role: Literal['citizen','responder']
@app.post('/api/demo-session')
def login(body:Login):
    if os.getenv('DEMO_MODE','true').lower()!='true': raise HTTPException(403,'Demo sessions disabled. Production identity integration is required.')
    token=secrets.token_urlsafe(32)
    with db() as c:
        user=dict(c.execute('SELECT * FROM users WHERE id=?',('demo-'+body.role,)).fetchone())
        c.execute('INSERT INTO sessions VALUES (?,?,?)',(token,user['id'],(datetime.now(timezone.utc)+timedelta(hours=12)).isoformat()))
    return {'token':token,'user':user,'demo':True}

@app.get('/api/health')
def health():
    with db() as c: c.execute('SELECT 1')
    return {'status':'ok','ai':'deterministic local fallback','demo_mode':os.getenv('DEMO_MODE','true').lower()=='true'}

@app.get('/api/incidents')
def incidents(user=Depends(auth)):
    with db() as c: items=all_incidents(c)
    return [i for i in items if user['role']=='responder' or i['reporter_id']==user['id']]

@app.get('/api/incidents/{iid}')
def detail(iid:str,user=Depends(auth)):
    with db() as c:
        incident=get_incident(c,iid,user)
        updates=[dict(r) for r in c.execute('SELECT a.*,u.name AS user_name FROM updates a JOIN users u ON u.id=a.user_id WHERE incident_id=? ORDER BY a.id DESC',(iid,))]
    return {**incident,'updates':updates}

class Extract(BaseModel):
    transcript:str=Field(min_length=3,max_length=6000)
    language:Literal['en-IN','hi-IN','mr-IN','hinglish']='en-IN'
    location:str=Field(default='',max_length=300)
    affected_count:int|None=Field(default=None,ge=0,le=100000)
    medical:bool|None=None
    danger:bool|None=None

@app.post('/api/extract')
def extract(body:Extract,user=Depends(auth)):
    with db() as c: existing=all_incidents(c)
    return orchestrator.extract(body.transcript,existing,language=body.language,location=body.location,affected_count=body.affected_count,medical=body.medical,danger=body.danger)

class GPS(BaseModel):
    latitude:float=Field(ge=-90,le=90)
    longitude:float=Field(ge=-180,le=180)
    accuracy:float=Field(ge=0)
class Submit(Extract):
    confirmed:bool
    count_unknown:bool=False
    gps:GPS|None=None
    request_id:str=Field(min_length=8,max_length=100)

@app.post('/api/incidents',status_code=201)
def submit(body:Submit,user=Depends(auth)):
    if user['role']!='citizen': raise HTTPException(403,'Citizen role required')
    if not body.confirmed: raise HTTPException(400,'Please review and confirm before submitting')
    if not body.location.strip(): raise HTTPException(422,'A user-reported location is required')
    if body.affected_count is None and not body.count_unknown: raise HTTPException(422,'Confirm affected count or explicitly mark it unknown')
    with db() as c:
        # Serializes ID generation and idempotent retries within one transaction.
        c.execute('BEGIN IMMEDIATE')
        previous=c.execute('SELECT incident_id FROM submissions WHERE user_id=? AND request_id=?',(user['id'],body.request_id)).fetchone()
        if previous: return get_incident(c,previous['incident_id'],user)
        data=orchestrator.extract(body.transcript,all_incidents(c),language=body.language,location=body.location,affected_count=body.affected_count,medical=body.medical,danger=body.danger)
        # Unknown is an explicit user correction, even if transcript contained a number.
        if body.count_unknown: data['affected_count']=None
        # Null is a citizen's explicit unknown at the confirmation boundary.
        data['medical']=body.medical
        data['immediate_danger']=body.danger
        data.update(orchestrator.triage.run(data))
        iid='AS-'+secrets.token_hex(4).upper()
        data.update(id=iid,reporter_id=user['id'],status='pending_review',location_source='user_reported',gps=body.gps.model_dump() if body.gps else None,created_at=now(),updated_at=now(),simulated=False)
        c.execute('INSERT INTO incidents VALUES (?,?,?)',(iid,user['id'],json.dumps(data)))
        c.execute('INSERT INTO submissions VALUES (?,?,?)',(user['id'],body.request_id,iid))
        c.execute('INSERT INTO updates(incident_id,user_id,previous_status,new_status,description,created_at) VALUES (?,?,?,?,?,?)',(iid,user['id'],None,'pending_review','Report recorded for review; no dispatch confirmed.',now()))
    return data

@app.get('/api/resources')
def resources(user=Depends(responder)):
    with db() as c: return [json.loads(r['data']) for r in c.execute('SELECT data FROM resources')]

def issue(c,user,payload):
    token=secrets.token_urlsafe(24)
    c.execute('INSERT INTO confirmations VALUES (?,?,?,?)',(token,user['id'],json.dumps(payload),(datetime.now(timezone.utc)+timedelta(minutes=5)).isoformat()))
    return token

class Change(BaseModel): target:Literal['in_progress','resolved','verified']
@app.post('/api/incidents/{iid}/propose')
def propose(iid:str,body:Change,user=Depends(responder)):
    with db() as c:
        i=get_incident(c,iid,user)
        token=issue(c,user,{'kind':'incident','id':iid,'target':body.target,'version':i['updated_at']})
    return {'confirmation_token':token,'message':f"Confirm changing {iid} to {body.target.replace('_',' ')}?"}

class ResourceChange(BaseModel):
    available:int=Field(ge=0,le=100000)
    associated_incident:str|None=None
@app.post('/api/resources/{rid}/propose')
def resource_propose(rid:str,body:ResourceChange,user=Depends(responder)):
    with db() as c:
        row=c.execute('SELECT data FROM resources WHERE id=?',(rid,)).fetchone()
        if not row: raise HTTPException(404,'Resource not found')
        resource=json.loads(row['data'])
        if body.associated_incident: get_incident(c,body.associated_incident,user)
        token=issue(c,user,{'kind':'resource','id':rid,'available':body.available,'associated_incident':body.associated_incident,'version':resource['updated_at']})
    return {'confirmation_token':token,'message':f'Confirm {rid}: {body.available} available (simulated)?'}

class Confirm(BaseModel): token:str=Field(max_length=200)
@app.post('/api/confirm')
def confirm(body:Confirm,user=Depends(responder)):
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        row=c.execute('SELECT * FROM confirmations WHERE token=? AND user_id=? AND expires>?',(body.token,user['id'],now())).fetchone()
        if not row: raise HTTPException(400,'Confirmation expired or already used. Propose the change again.')
        p=json.loads(row['payload'])
        if p['kind']=='incident':
            i=get_incident(c,p['id'],user)
            if i['updated_at']!=p['version']: raise HTTPException(409,'Incident changed. Review the latest details and try again.')
            old=i['status'] if p['target']!='verified' else i['verification_status']
            if p['target']=='verified': i['verification_status']='verified'
            else: i['status']=p['target']
            i['updated_at']=now()
            c.execute('UPDATE incidents SET data=? WHERE id=?',(json.dumps(i),i['id']))
            c.execute('INSERT INTO updates(incident_id,user_id,previous_status,new_status,description,created_at) VALUES (?,?,?,?,?,?)',(i['id'],user['id'],old,p['target'],'Confirmed demo responder update. No external dispatch performed.',now()))
        else:
            resource=json.loads(c.execute('SELECT data FROM resources WHERE id=?',(p['id'],)).fetchone()['data'])
            if resource['updated_at']!=p['version']: raise HTTPException(409,'Resource changed. Review and propose again.')
            old=str(resource['available'])
            resource.update(available=p['available'],associated_incident=p['associated_incident'],updated_at=now())
            c.execute('UPDATE resources SET data=? WHERE id=?',(json.dumps(resource),p['id']))
            c.execute('INSERT INTO updates(incident_id,user_id,previous_status,new_status,description,created_at) VALUES (?,?,?,?,?,?)',(p['associated_incident'],user['id'],old,str(p['available']),f"Simulated resource {p['id']} availability updated",now()))
        c.execute('DELETE FROM confirmations WHERE token=?',(body.token,))
    return {'ok':True}

class Command(BaseModel):
    command:str=Field(min_length=2,max_length=1000)
    selected_id:str|None=None
@app.post('/api/command')
def command(body:Command,user=Depends(responder)):
    with db() as c:
        result=orchestrator.coordination.run(body.command,all_incidents(c),[json.loads(r['data']) for r in c.execute('SELECT data FROM resources')],body.selected_id)
        if result['kind']=='proposal':
            i=get_incident(c,result['incident_id'],user)
            result['confirmation_token']=issue(c,user,{'kind':'incident','id':i['id'],'target':result['target'],'version':i['updated_at']})
        if result['kind']=='latest' and result['incident_id']:
            row=c.execute('SELECT description,created_at FROM updates WHERE incident_id=? ORDER BY id DESC LIMIT 1',(result['incident_id'],)).fetchone()
            result['message']=row['description']+' '+row['created_at'] if row else 'No updates recorded.'
    return result

@app.get('/api/audit')
def audit(user=Depends(responder)):
    with db() as c: return [dict(r) for r in c.execute('SELECT a.*,u.name AS user_name FROM updates a JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 30')]

dist=Path(__file__).resolve().parent.parent/'dist'
if dist.exists():
    app.mount('/assets',StaticFiles(directory=dist/'assets'),name='assets')
    @app.get('/')
    def index(): return FileResponse(dist/'index.html')
