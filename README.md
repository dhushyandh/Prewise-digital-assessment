# Folio | Request management

Create a draft, submit it for review and track the decision. The dashboard supports search, status filters and an activity timeline.

## Run locally

Use Node 24 and npm. No external accounts are needed for the basic workflow.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Choose Creator, continue, create a request, save the draft, open it and submit. Sign out, select Reviewer and open the submitted request. Approve or reject it. Switch back to Creator to inspect the activity timeline. Use Refresh to pick up changes in another window.

```sh
npm test
npm run build
npm run check
npm start
```

Tests cover both roles across all states and actions, ownership, visibility, input validation and mocked structured extraction. The build also checks TypeScript.

## Design and assumptions

- Next.js App Router serves a React dashboard and a JSON API. The UI displays the actions returned by the API. The server checks each mutation independently.
- lib/session.ts resolves two fixed demo identities using signed, HttpOnly cookies that expire after eight hours. The server assigns roles. Local passwordless mode is only for trusted development.
- lib/workflow.ts owns the transition rules. A creator sees only their requests. Reviewers see requests once submitted, including their later outcomes. Reviewers cannot decide their own requests.
- lib/store.ts uses process memory by default. Restarting clears it and serverless instances can disagree. PostgreSQL stores one JSONB document per request so history and status are updated together. A transaction locks the row and checks its latest state before writing. For larger workloads move visibility filtering to indexed database columns and paginate.
- Cancellation is allowed once for any unapproved request, including rejected requests. Approved and cancelled requests are terminal. There is no editing or resubmission after rejection.

| Actor | From | Action | To |
|---|---|---|---|
| Creator | New | Create | Draft |
| Owner | Draft | Submit | Submitted |
| Reviewer | Submitted | Approve or Reject | Approved or Rejected |
| Owner | Draft, Submitted or Rejected | Cancel | Cancelled |

## API

Send JSON with the session cookie. All bodies are strict Zod schemas.

| Method and endpoint | Input or result |
|---|---|
| GET /api/session | Current user and enabled features |
| POST /api/session | {"id":"creator","password":""} or reviewer |
| DELETE /api/session | Sign out |
| GET /api/requests | Visible items with available actions |
| POST /api/requests | {"title":"Monitor","description":"Second display for testing"} returns 201 |
| PATCH /api/requests/{id} | {"action":"Submit"} or Approve, Reject, Cancel |
| POST /api/extract | {"notes":"Need a monitor for testing"} returns editable fields |

Errors include an error object with code and message. Examples include 401 for a missing session, 403 for the wrong role, 404 for missing records and 409 for a stale decision.

## Configuration and hosting

Copy .env.example to .env.local for local settings. For Vercel use the Next.js preset and set production variables before deploying. Keep secrets off the client and out of Git.

1. Set SESSION_SECRET to a random value of at least 32 characters and provide distinct CREATOR_PASSWORD and REVIEWER_PASSWORD values. All three are required on Vercel or with a database. Set SECURE_COOKIE=true on other HTTPS hosts.
2. For persistence run schema.sql as the owner of a dedicated PostgreSQL database. Set DATABASE_URL to the server-side owner connection string with TLS enabled. A Supabase transaction pooler works with prepared statements disabled. Without this variable the app uses temporary memory.
3. To enable AI set OPENAI_API_KEY and optionally OPENAI_MODEL to a model supporting strict JSON schema output. In New request, expand Draft from notes. Only Fill fields sends notes to OpenAI. lib/extract.ts validates the result again with Zod. The creator reviews the text before saving. Manual creation remains available if extraction fails.

Use sample data only. For a public service add individual accounts, rate limits, spending limits for model calls and data retention controls before onboarding real users.
