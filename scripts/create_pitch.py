"""Regenerate the required text-based PDF: pip install -r requirements-docs.txt."""
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.platypus import Paragraph
from reportlab.lib.styles import ParagraphStyle
import fitz

ROOT=Path(__file__).resolve().parent.parent
OUT=ROOT/'output/pdf';OUT.mkdir(parents=True,exist_ok=True)
TMP=ROOT/'tmp/pdfs';TMP.mkdir(parents=True,exist_ok=True)
W,H=960,540
NAVY='#102439';TEAL='#62b9ab';WHITE='#f2f6fa';MUTED='#a0b3c3'
c=canvas.Canvas(str(OUT/'awaaze-pitch.pdf'),pagesize=(W,H))
c.setTitle('Awaaze - Voice-first disaster response coordination')
c.setAuthor('Awaaze')
body=ParagraphStyle('body',fontName='Helvetica',fontSize=17,leading=25,textColor=HexColor(MUTED))
def para(text,x,y,width,style=body):
    p=Paragraph(text,style);_,height=p.wrap(width,H)
    assert y-height>(32 if style.name=='aside' else 84), f'Text overflow: {text}'
    p.drawOn(c,x,y-height)
    return y-height
def page(n,kicker,title,items,aside=None):
    c.setFillColor(HexColor(NAVY));c.rect(0,0,W,H,fill=1,stroke=0)
    c.setFillColor(HexColor(TEAL));c.setFont('Helvetica-Bold',12);c.drawString(54,H-48,kicker.upper())
    y=H-88
    title_style=ParagraphStyle('title',fontName='Helvetica-Bold',fontSize=34,leading=41,textColor=HexColor(WHITE))
    y=para(title,54,y,850,title_style)-26
    for heading,text in items:
        if heading:
            st=ParagraphStyle('heading',fontName='Helvetica-Bold',fontSize=17,leading=23,textColor=HexColor(TEAL))
            y=para(heading,54,y,830,st)-5
        y=para(text,54,y,830)-18
    if aside:
        st=ParagraphStyle('aside',fontName='Helvetica',fontSize=11,leading=16,textColor=HexColor(MUTED))
        para(aside,54,76,825,st)
    c.setFillColor(HexColor(MUTED));c.setFont('Helvetica',10)
    c.drawString(54,28,'AWAAZE  /  WISPR FLOW x SCALER  /  ROUND 2 PROTOTYPE')
    c.drawRightString(W-54,28,f'{n:02d}')
    c.showPage()

page(1,'Awaaze','When every second matters,<br/>every voice should be heard.',[
    ('Voice-first disaster reporting for India','Citizens speak. Awaaze organizes the report. Human responders review facts and record updates.'),
    ('Working hackathon prototype','React + FastAPI + persistent SQLite. Browser voice and text fallback. Starts without secret keys.')],
    'Prototype only. Fictional seed data and simulated resources. No official emergency integration or rescue dispatch.')
page(2,'Problem and solution','Spoken reports need structure',[
    ('Citizen problem','In a stressful situation, long forms and unfamiliar language can make reporting harder.'),
    ('Responder problem','Fragmented messages make it difficult to find locations, understand medical needs, spot repeat reports, and track updates.'),
    ('Awaaze solution','Preserve the original words, ask for essential missing details, and create a reviewable incident record.')])
page(3,'Users','Two experiences, one shared record',[
    ('People affected by disasters','A mobile-first report flow with English, Hindi, Marathi, and mixed-language vocabulary support. Confirm location and affected count before submission.'),
    ('NGO coordinators and field responders','A dashboard for reported incidents, voice-assisted retrieval, explicit verification, and confirmed updates with an audit history.')],
    'Initial user groups are hypotheses. No partner adoption, usage, rescue outcomes, or language-accuracy claim has been established.')
page(4,'Citizen experience','Speak. Clarify. Review. Submit.',[
    ('Capture the original report','Browser speech recognition or text input. Language selection and visible transcription. Draft transcript, location, and count are saved locally.'),
    ('Resolve uncertainty','Ask for a location/landmark and count. Allow explicit unknowns and manual corrections. GPS is optional and stored separately.'),
    ('Record only after confirmation','Return a unique incident ID from the backend. Start as pending review and unverified. Never imply rescue assignment.')])
page(5,'Responder experience','Hands-free access, deliberate changes',[
    ('Retrieve and understand','Say or type: Show urgent incidents near Kurla. Open AS-001. Read the latest update. Listen to the selected incident summary.'),
    ('Confirm every mutation','Prepare an in-progress, resolved, or verified update. Confirm with a button or voice. Resource updates follow the same proposal/confirmation process.'),
    ('Keep a record','Server checks responder permission, confirmation expiry, and record version. Each applied change records its responsible user and timestamp.')])
page(6,'Product architecture','One application, clear responsibilities',[
    ('React / TypeScript client','Responsive citizen and responder UI. Web Speech API and speech synthesis. Text fallback, optional GPS, and local draft storage.'),
    ('FastAPI backend','Validated API, scoped reads, opaque demo sessions, confirmation tokens, and four AI workflow modules.'),
    ('SQLite on a persistent Docker volume','Transactional incident, resource, and audit records. One multi-stage Docker build serves the UI and API on port 3000.')],
    'SQLite suits a single-instance prototype. Production identity, migrations, PostgreSQL and operational hardening remain future work.')
page(7,'AI workflows','Four bounded modules, human oversight',[
    ('Report + Verification','Extract limited vocabulary and counts; retain unknowns. Flag missing fields and possible duplicates by type, locality, and a 24-hour window.'),
    ('Triage + Coordination','Explain suggested review priority from reported medical need/danger. Retrieve incident information and prepare authorized changes.'),
    ('Central orchestration','Structured Python inputs/outputs. Optional OpenAI-compatible hints have a timeout and local fallback. No model can dispatch a team.')])
page(8,'Market assumptions','Start with a supervised local pilot',[
    ('First user hypothesis','Two NGO/community response teams, 10 coordinators per team, and 500 invited citizens per team: 20 operators and 1,000 potential reporters.'),
    ('Illustrative expansion scenario','100 organizations x 20 operator seats = 2,000 seats. At a hypothetical INR 500 per seat/month: INR 1.2 crore annual recurring revenue.'),
    ('Validation required','These are planning assumptions, not measured demand or a sourced national market estimate. Test willingness to adopt/pay and procurement constraints in interviews.')])
page(9,'Dependencies and resilience','The core works without paid AI',[
    ('Voice and language','Browser speech recognition may use vendor services and require internet. Availability and mixed-language quality vary. Retry and manual input remain available.'),
    ('Models and infrastructure','Local rules need no model key. Optional hosted model hints send transcripts externally; timeout/failure uses local extraction. Docker host, network, and durable storage are required.'),
    ('Cost or service interruption','Disable paid hints, retain the transcript, and use manual review. No map, geocoder, telephony, Wispr runtime dependency, or official dispatch API is connected.')])
page(10,'Business model and launch','Earn trust in drills before live use',[
    ('First 30 days - discovery','Interview NGO coordinators and multilingual citizens. Recruit two prospective drill partners; agree on consent, success criteria, and responder responsibilities.'),
    ('Days 31-60 - supervised drills','Run fictional flood scenarios. Measure completion rate, corrected field errors, time to review, duplicate false positives, and audit completeness.'),
    ('Days 61-90 - evaluate a paid pilot','Test an organization subscription for training, configuration, and coordination tools. Keep citizen reporting free. Pricing and partnerships remain hypotheses.')])
page(11,'Risks and safety','Human review is the operating boundary',[
    ('False information and extraction errors','Reports remain unverified. Original text is preserved; users correct details. Duplicate flags do not merge records. Urgency is a recommendation, not clinical classification.'),
    ('Demo access is not production identity','Roles are openly selectable and citizens share a demo account. Use fictional information. A pilot needs vetted identities, access policy, privacy controls, anti-abuse measures, and review.'),
    ('Connectivity and accountability','Drafts survive locally, but submission requires backend confirmation. No dispatch, assignment, ETA, agency partnership, or guaranteed response is claimed.')])
page(12,'Roadmap and next milestone','Prove the reporting loop in the field',[
    ('Implemented now','Citizen review/submission, optional GPS, persistent reports, four modules, responder retrieval, confirmed changes, resource simulation, audit history, and text fallback.'),
    ('Next','Evaluate real multilingual speech/noise samples; add production identity, retention/consent controls, monitoring, migrations, and field-tested operating procedures.'),
    ('Pilot milestone','Seek two supervised drill partners. Advance only when report completeness and responder review improve without hiding uncertainty or overstating response capability.')],
    'Submission: public GitHub code, actual product demo on YouTube under 3 minutes, and this text-based PDF. Optional live hosting is separate.')
c.save()
doc=fitz.open(OUT/'awaaze-pitch.pdf')
assert len(doc)==12
for i,p in enumerate(doc):
    assert len(p.get_text())>100
    p.get_pixmap(matrix=fitz.Matrix(1,1)).save(TMP/f'slide-{i+1:02d}.png')
print(f'Created {len(doc)} text-based slides: {OUT / "awaaze-pitch.pdf"}')
