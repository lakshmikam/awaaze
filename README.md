# Awaaze

**When Every Second Matters, Every Voice Should Be Heard.**

A working hackathon prototype for multilingual disaster reporting and responder coordination. React/TypeScript + FastAPI + persistent SQLite. No API keys are required. All seeded incidents and resources are fictional. No emergency-service integration or dispatch exists.

## Start with Docker

Install Docker Engine/Desktop with Compose v2, then run from this folder:

```sh
docker compose up --build
```

Open **http://localhost:3000**. Subsequent runs can use `docker compose up`. The same container serves the compiled UI and API on port 3000. The main screen opens without a `.env` file, keys, or manual dependency installation. Choose Citizen or Responder to enter a demo session. Six fictional Mumbai reports and four simulated resource types are seeded once. Data survives restarts in the `awaaze-data` named volume.

To stop: `docker compose down`. To intentionally erase demo data: `docker compose down -v` (deletes all reports in that volume).

The supplied Round 2 rules require a Docker Compose file, not a specified official starter. This repository was written from scratch after those rules were supplied. It does not claim to use an official hackathon template.

## Demo flows

1. Select Citizen, then Report emergency. Speak or type: “Kurla mein building mein paani bhar gaya hai. Chaar log phanse hain, ek elderly person injured hai.”
2. Select Organize my report. Confirm the building/landmark, affected count, medical need, and immediate danger. Unknown values remain unknown. GPS is optional and stored separately from the reported location.
3. Read the summary, review the details, and confirm submission. The API returns a unique incident ID; the report appears in My reports. Submission does not confirm rescue dispatch.
4. Switch role using the sidebar logout button; select Responder. Use Voice assistant or type “Show urgent incidents near Kurla”.
5. Say “Open AS-001”, then “Mark this incident as in progress”. Review the confirmation dialog; confirm by button or say “confirm”. Inspect the incident history.
6. Review simulated resources. Availability updates also require confirmation and enter the audit trail.

Chrome/Edge on localhost or HTTPS generally offer the best browser speech-recognition support. Support and language availability vary; browser speech may require internet and a browser-vendor service. Text input remains available on every voice flow. English responder commands are supported; citizen extraction includes a limited English, Hindi, Marathi, and transliterated Hindi vocabulary. This is not a general multilingual model. The interface itself is English.

## Architecture

```mermaid
flowchart LR
  UI[React UI: voice or text] --> API[FastAPI: session and permission checks]
  API --> O[Orchestrator]
  O --> R[Report Agent: conservative extraction]
  O --> V[Verification Agent: missing fields and duplicate flags]
  O --> T[Triage Agent: explained review priority]
  O --> C[Coordination Agent: retrieval and proposed changes]
  API --> DB[(SQLite: persistent Docker volume)]
  R -. optional hints .-> L[OpenAI-compatible provider]
```

One backend process, four bounded Python modules, no autonomous background agents. SQLite avoids another service for this prototype and uses transactions, foreign keys, a 15-second busy timeout, and idempotent report requests. For deployment across multiple replicas, migrate to PostgreSQL and introduce migrations; do not share SQLite across containers.

### Agent contracts and failure handling

| Module | Input | Structured output | Failure behavior |
| --- | --- | --- | --- |
| Report | Transcript, language, confirmed fields | Type, reported location, count, medical/danger flags, missing fields, warnings | Unknown facts stay unknown; original preserved; optional AI failure falls back locally |
| Verification | Extracted facts and stored reports | Unverified state, possible duplicate IDs, incomplete fields | Human review; no automatic merging or verification |
| Triage | Reported medical/danger flags | Suggested priority and reasons | Standard review if insufficient evidence; never a verified classification |
| Coordination | Command, selected incident, incidents/resources | Results, summary, or proposed change | Ambiguous selection asks for ID; mutations require a server-issued token |

Duplicate matching compares incident type, named Mumbai locality, open status, and a 24-hour window. It is deliberately broad and can flag unrelated reports. Priority uses reported medical need and immediate danger; it is not clinical triage. Negation and language rules are limited; citizen correction and human review are essential.

### Persistent records

- `users`: demo identity, role, preferred language (the UI preference is stored per browser).
- `sessions`: opaque random tokens with a 12-hour lifetime.
- `incidents`: reporter foreign key and structured JSON, original transcript, language, reported location, optional GPS, count, medical/danger flags, priority reasons, verification, status, timestamps.
- `resources`: simulated inventory, availability, associated incident, timestamp.
- `updates`: append-only application audit history with responsible user, previous/new state, description, timestamp. This is not a tamper-proof audit store.
- `confirmations`: user-bound, five-minute, single-use proposals with optimistic version checks.
- `submissions`: idempotency key per user prevents duplicate report creation on retry.

Citizen reads are scoped by reporter ID. Responder commands, resources, verification, and status changes require responder permission at the API. Conflicting updates return HTTP 409 and require a new proposal.

## Configuration

Every variable is optional. `.env.example` contains placeholders; Compose supplies defaults without `.env`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DEMO_MODE` | `true` | Open demo role selection; `false` disables new demo sessions. Does not add production authentication. |
| `AWAAZE_DB` | `awaaze.db` locally; `/data/awaaze.db` in Docker | SQLite path. Compose fixes the container path for persistence. |
| `LLM_BASE_URL` | empty | Optional OpenAI-compatible API root ending in `/v1`. |
| `LLM_API_KEY` | empty | Optional server-side provider secret. Never exposed in frontend code. |
| `LLM_MODEL` | empty | Provider model ID. All three LLM fields must be set to activate hints. |

The optional LLM supplies type/location hints with an eight-second timeout. Local extraction and explicit user corrections remain authoritative. Location hints are not silently used as reported locations. Provider failure adds a visible warning. Do not commit keys. External provider requests send the transcript; use fictional content.

## Local development

Requires Node 22+ and Python 3.11+:

```sh
npm ci
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

In a second terminal: `npm run dev`, then open Vite's printed URL. Vite proxies `/api` to port 8000. For a single-server run, execute `npm run build`, then `python -m uvicorn backend.main:app --host 127.0.0.1 --port 3000`.

## Validation

```sh
npm run build
python -m pytest -q
docker compose up --build -d --wait
curl --fail http://localhost:3000/api/health
curl --fail http://localhost:3000/
```

GitHub Actions runs the frontend build, API/agent tests, and clean Compose startup on Ubuntu. A workflow file is not evidence of a passed remote CI run. See `docs/VALIDATION.md` for actual checks and manual acceptance steps.

## Scope and real-world readiness

This is a supervised demo, not a live emergency intake system. Roles are openly selectable; all demo citizens share one identity. Citizen reports are scoped server-side, but the demo identity is shared. Use fictional information. Unfinished transcript/location/count drafts persist on the current device; submission needs a successful backend response. There is no offline submission queue, map/geocoder, SMS, telephony, dispatch, ETA, agency integration, or vetted responder enrollment.

Before a real pilot: replace demo sessions with verified identity and organization membership; add consent/retention controls, rate limits, anti-abuse checks, encrypted backups, monitoring, multilingual/negation evaluation, responder training, accessibility testing, and operating partnerships. Production authentication must not rely on a client-selected role.

## Submission materials

- `output/pdf/awaaze-pitch.pdf`: text-based investment-style pitch deck.
- `docs/DEMO_SCRIPT.md`: timed walkthrough under three minutes.
- `docs/SUBMISSION.md`: final publishing checklist and supplied deadline.
- `docs/VALIDATION.md`: tested behavior and limits.

Public repository: https://github.com/lakshmikam/awaaze. The actual YouTube recording/upload remains a separate submission step. Optional hosting needs the backend, persistent disk, and HTTPS for microphone use away from localhost; a static-only deployment is insufficient.
