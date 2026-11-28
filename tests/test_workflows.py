import importlib
import json
import pytest
from fastapi.testclient import TestClient

@pytest.fixture
def env(tmp_path,monkeypatch):
    monkeypatch.setenv('AWAAZE_DB',str(tmp_path/'test.db'))
    monkeypatch.setenv('DEMO_MODE','true')
    monkeypatch.delenv('LLM_API_KEY',raising=False)
    import backend.main as main
    importlib.reload(main)
    client=TestClient(main.app)
    def session(role):
        res=client.post('/api/demo-session',json={'role':role})
        assert res.status_code==200
        return {'Authorization':'Bearer '+res.json()['token']}
    return client,session('citizen'),session('responder'),main

@pytest.mark.parametrize('text,lang',[
    ('Four people are trapped in flooding near Kurla station. One person injured.','en-IN'),
    ('Kurla mein building mein paani bhar gaya hai. Chaar log phanse hain, ek elderly person injured hai.','hinglish'),
    ('कुर्ला स्टेशन जवळ पाणी भरले आहे. चार लोक अडकले आहेत. एक जण जखमी आहे.','mr-IN'),
    ('कुर्ला में पानी है। चार लोग फंसे हैं, एक घायल है।','hi-IN'),
])
def test_multilingual_extraction(env,text,lang):
    c,cit,_,_=env
    r=c.post('/api/extract',headers=cit,json={'transcript':text,'language':lang})
    assert r.status_code==200
    d=r.json()
    assert d['affected_count']==4
    assert d['medical'] is True
    assert d['incident_type']=='Flooding'
    assert d['verification_status']=='unverified'
    assert d['suggested_priority']=='urgent'
    assert d['possible_duplicates']
    assert d['original_transcript']==text

def test_missing_and_uncertain(env):
    c,cit,_,_=env
    d=c.post('/api/extract',headers=cit,json={'transcript':'Maybe four people need help'}).json()
    assert 'location' in d['missing'] and 'affected_count' in d['missing']
    assert d['location']=='' and d['affected_count'] is None
    d=c.post('/api/extract',headers=cit,json={'transcript':'Four or five people trapped in Kurla'}).json()
    assert d['affected_count'] is None
    assert 'landmark' in d['missing']

def test_negation_does_not_claim_medical(env):
    c,cit,_,_=env
    d=c.post('/api/extract',headers=cit,json={'transcript':'Four people in Kurla. No injuries.'}).json()
    assert d['medical'] is False

def report_payload():
    return {'transcript':'Four people trapped in flooding, one injured','language':'en-IN','location':'Shanti Apartments near Kurla station, Mumbai','affected_count':4,'confirmed':True,'request_id':'unique-report-test'}

def test_submit_persistence_and_idempotency(env):
    c,cit,resp,m=env
    p=report_payload()
    bad=c.post('/api/incidents',headers=cit,json={**p,'confirmed':False})
    assert bad.status_code==400
    first=c.post('/api/incidents',headers=cit,json=p)
    assert first.status_code==201
    d=first.json()
    again=c.post('/api/incidents',headers=cit,json=p)
    assert again.json()['id']==d['id']
    assert d['status']=='pending_review' and d['verification_status']=='unverified'
    assert d['original_transcript']==p['transcript']
    assert d['id'] in [i['id'] for i in c.get('/api/incidents',headers=resp).json()]
    m.initialize() # Restart initialization preserves submitted record.
    with m.db() as db:
        assert db.execute('SELECT count(*) FROM incidents WHERE id=?',(d['id'],)).fetchone()[0]==1

def test_explicit_unknown_and_corrected_facts(env):
    c,cit,_,_=env
    d=c.post('/api/incidents',headers=cit,json={**report_payload(),'affected_count':None,'count_unknown':True,'medical':False,'danger':False}).json()
    assert d['affected_count'] is None and d['medical'] is False
    assert d['suggested_priority']=='standard'
    d=c.post('/api/incidents',headers=cit,json={**report_payload(),'request_id':'second-uncertain','transcript':'Maybe four people trapped, one injured','affected_count':7,'medical':None,'danger':None}).json()
    assert d['affected_count']==7 and d['medical'] is None and d['immediate_danger'] is None
    assert d['suggested_priority']=='standard'

def test_responder_voice_confirmation_and_audit(env):
    c,_,resp,_=env
    r=c.post('/api/command',headers=resp,json={'command':'Show urgent incidents near Kurla'}).json()
    assert set(r['ids'])=={'AS-001','AS-006'}
    r=c.post('/api/command',headers=resp,json={'command':'Open AS-001'}).json()
    assert r['kind']=='open' and 'reportedly' in r['message']
    proposal=c.post('/api/command',headers=resp,json={'command':'Mark this incident as in progress','selected_id':'AS-001'}).json()
    assert c.get('/api/incidents/AS-001',headers=resp).json()['status']=='pending_review'
    token=proposal['confirmation_token']
    assert c.post('/api/confirm',headers=resp,json={'token':token}).status_code==200
    detail=c.get('/api/incidents/AS-001',headers=resp).json()
    assert detail['status']=='in_progress'
    assert detail['updates'][0]['user_name']=='Meera Patil'
    assert c.post('/api/confirm',headers=resp,json={'token':token}).status_code==400

def test_access_controls(env):
    c,cit,resp,m=env
    assert c.get('/api/incidents').status_code==401
    assert c.post('/api/incidents/AS-001/propose',headers=cit,json={'target':'resolved'}).status_code==403
    assert c.post('/api/command',headers=cit,json={'command':'Mark AS-001 resolved'}).status_code==403
    assert c.get('/api/resources',headers=cit).status_code==403
    token=c.post('/api/incidents/AS-001/propose',headers=resp,json={'target':'resolved'}).json()['confirmation_token']
    assert c.post('/api/confirm',headers=cit,json={'token':token}).status_code==403
    with m.db() as db:
        db.execute("INSERT INTO users VALUES ('other','Other citizen','citizen','en-IN')")
        d=json.loads(db.execute("SELECT data FROM incidents WHERE id='AS-001'").fetchone()[0]);d['reporter_id']='other'
        db.execute("UPDATE incidents SET reporter_id='other',data=? WHERE id='AS-001'",(json.dumps(d),))
    assert c.get('/api/incidents/AS-001',headers=cit).status_code==403
    assert 'AS-001' not in [i['id'] for i in c.get('/api/incidents',headers=cit).json()]

def test_stale_confirmation_and_resource_audit(env):
    c,_,resp,_=env
    a=c.post('/api/incidents/AS-001/propose',headers=resp,json={'target':'resolved'}).json()
    b=c.post('/api/incidents/AS-001/propose',headers=resp,json={'target':'in_progress'}).json()
    assert c.post('/api/confirm',headers=resp,json={'token':b['confirmation_token']}).status_code==200
    assert c.post('/api/confirm',headers=resp,json={'token':a['confirmation_token']}).status_code==409
    r=c.post('/api/resources/R-01/propose',headers=resp,json={'available':8,'associated_incident':'AS-001'}).json()
    assert c.get('/api/resources',headers=resp).json()[0]['available']==12
    assert c.post('/api/confirm',headers=resp,json={'token':r['confirmation_token']}).status_code==200
    assert c.get('/api/resources',headers=resp).json()[0]['available']==8
    assert any('R-01' in u['description'] for u in c.get('/api/audit',headers=resp).json())

def test_external_ai_failure_falls_back(env,monkeypatch):
    c,cit,_,_=env
    monkeypatch.setenv('LLM_BASE_URL','http://provider.invalid/v1')
    monkeypatch.setenv('LLM_API_KEY','test-placeholder')
    monkeypatch.setenv('LLM_MODEL','test-model')
    def fail(*args,**kwargs): raise RuntimeError('provider unavailable')
    monkeypatch.setattr('backend.agents.httpx.Client',fail)
    d=c.post('/api/extract',headers=cit,json={'transcript':'Four people trapped near Kurla station in flooding'}).json()
    assert d['extraction_mode']=='local' and d['affected_count']==4
    assert any('fallback' in w for w in d['warnings'])

def test_validation_and_demo_disable(env,monkeypatch):
    c,cit,resp,_=env
    assert c.post('/api/incidents',headers=cit,json={**report_payload(),'affected_count':-1}).status_code==422
    assert c.post('/api/resources/R-01/propose',headers=resp,json={'available':-2}).status_code==422
    monkeypatch.setenv('DEMO_MODE','false')
    assert c.post('/api/demo-session',json={'role':'responder'}).status_code==403
