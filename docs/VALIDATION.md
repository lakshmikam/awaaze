# Validation record

Checked on 28 November 2026 in the provided Windows workspace.

## Passed

- TypeScript compilation and Vite production build. Vite updated to the patched 6.4.6 release; npm reported zero vulnerabilities after the update.
- 13 pytest cases covering English, Hinglish, Hindi, and Marathi transcript extraction; missing location; ambiguous counts; injury subsets versus affected total; explicit user corrections; duplicate flags; confirmed/idempotent persistence; citizen access restrictions; responder retrieval and summary; confirmation replay protection; stale changes; resource updates/audit; external model failure; validation; and disabling new demo sessions.
- Actual local FastAPI server starts successfully and serves the built frontend at port 3000 without keys or .env.
- Chrome UI: Citizen entry, Hinglish report via text fallback, extraction, landmark correction, review checkbox, API-confirmed submission, unique ID, unverified/pending state, and original transcript display.
- Chrome UI: Switch to Responder, new report on dashboard, urgent Kurla command results, incident detail, status proposal, confirmation, updated status, and audit entry attributed to Meera Patil.
- Chrome UI: Typed responder command produces a confirmation dialog; cancellation leaves the recorded status unchanged.
- Chrome UI at a 390 x 844 viewport: responsive assistant and usable sidebar menu; viewport reset after testing.
- PDF: 12 selectable-text slides generated and rendered, with overflow assertions. Market and pricing numbers are explicitly illustrative assumptions.
- **Clean Linux Docker verification:** GitHub Actions run https://github.com/lakshmikam/awaaze/actions/runs/46150546254 passed dependency installation, production build, all 13 tests, `docker compose up --build -d --wait`, and HTTP checks for both `/api/health` and the Awaaze main screen. No secret keys or .env file were supplied.
- **Public source:** code and the PDF deck were pushed to https://github.com/lakshmikam/awaaze.

## Not yet verified

- **Windows Docker execution:** Docker is not installed or on PATH on the local machine. Clean Linux Compose startup passed in GitHub Actions as noted above; a Windows Docker run was not performed.
- **Real microphone and speaker behavior:** browser speech recognition and synthesis are implemented, but actual spoken audio, background noise, permission denial, and vendor service outages require a person/browser microphone session. Text fallback was exercised. Automated API tests use transcripts, not audio.
- **Offline browser behavior:** local draft saving and a connection indicator are implemented. A real network-disconnect/reconnect session still needs manual acceptance testing.
- **External model success:** provider failure fallback is tested. No paid provider key was used to test successful model hints.
- **YouTube:** a timed demo script is prepared. The actual recording and upload have not been completed.

## Final manual acceptance

1. Run the app from a fresh clone using `docker compose up` with no .env. Confirm http://localhost:3000 shows Awaaze.
2. Speak one report in English and one in Hindi/Hinglish or Marathi. Check every extracted fact, then submit.
3. Deny microphone/GPS access; verify the text flow still works. Retry speech errors twice and confirm the alternative input remains usable.
4. Start a draft, disconnect the network, reload, and check its transcript/location/count remain. Reconnect and retry submission; only backend success should show a report ID.
5. Speak responder retrieval, summary and status commands. Confirm a mutation and inspect its audit entry. Cancel another mutation.
6. Restart the app and confirm submitted reports remain. Ask a friend to repeat the clean clone/Compose test.
