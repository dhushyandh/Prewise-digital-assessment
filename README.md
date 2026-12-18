# Folio | Request management

Create a draft, submit it for review and track the decision. The dashboard supports search, status filters, sorting, decision history and dismissible notifications. The Folio mark combines a folded request form with a check.

## Try Folio

[Open the deployed dashboard](https://folio-requests-dhushyandh.vercel.app). Choose a role and enter the supplied assessment password. Both roles can share a sign-in code only when SHARED_DEMO_PASSWORD is set on the demo deployment. For a passwordless walkthrough, use the local setup below without environment variables.

1. As Creator, choose **Draft with AI** on the configured deployment. Enter “I need a second monitor by Friday to test desktop layouts.” Review the suggested fields and adjust the title. Locally you can enter both fields manually.
2. Save the draft. In a private window, sign in as Reviewer. The draft should be absent from the review queue.
3. Submit the draft as Creator. Watch the review queue update automatically, open the request and approve it.
4. The Creator dashboard updates automatically. Open the request to see Draft → Submitted → Approved in its history. Cancellation is now unavailable.

## Run locally

Use Node 24 and npm. No external accounts are needed for the basic workflow.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Choose Creator, continue, create a request, save the draft, open it and submit. Sign out, select Reviewer and open the submitted request. Approve or reject it. Switch back to Creator to inspect the activity timeline. Alternatively, choose Send for review when creating a request or on a private draft row. Open dashboards update automatically, including the status in an open request dialog. A green Live indicator confirms the event stream has connected. To test both roles together, use separate browser profiles or a private window because tabs share a session cookie.

```sh
npm test
npm run build
npm run check
npm start
```

Tests cover both roles across all states and actions, ownership, visibility, input validation and mocked structured extraction. The build also checks TypeScript.

### Check the HTTP workflow

With the local app running at http://localhost:3000 in passwordless memory mode, run `node scripts/verify-api.mjs` in a second terminal. It creates three temporary requests and checks access control, strict field validation, draft privacy, duplicate submissions, approval, rejection, cancellation and the saved history. It only sends invalid or unauthorized extraction requests, so it needs no model credentials.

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
| POST /api/requests/submit | Same fields as creation. Applies Draft then Submitted in one write and returns 201. |
| PATCH /api/requests/{id} | {"action":"Submit"} or Approve, Reject, Cancel |
| POST /api/extract | {"notes":"Need a monitor for testing"} returns editable fields |

Errors include an error object with code and message. Examples include 401 for a missing session, 403 for the wrong role, 404 for missing records and 409 for a stale decision.

## Configuration and hosting

Copy .env.example to .env.local for local settings. For Vercel use the Next.js preset and set production variables before deploying. Keep secrets off the client and out of Git.

1. Set SESSION_SECRET to a random value of at least 32 characters and provide distinct CREATOR_PASSWORD and REVIEWER_PASSWORD values. For isolated sample data only, SHARED_DEMO_PASSWORD can replace both passwords. Keep SESSION_SECRET set in either configuration. Set SECURE_COOKIE=true on other HTTPS hosts.
2. For persistence run schema.sql as the owner of a dedicated PostgreSQL database. Set DATABASE_URL to the server-side owner connection string with TLS enabled. A Supabase transaction pooler works with prepared statements disabled. Without this variable the app uses temporary memory.
3. Set GEMINI_API_KEY to use Gemini. The default GEMINI_MODEL is gemini-3.1-flash-lite. Alternatives are OPENAI_API_KEY with OPENAI_MODEL, or AI_GATEWAY_API_KEY with AI_GATEWAY_MODEL. Vercel OIDC is opt-in via USE_AI_GATEWAY=true. Only the first configured provider receives the notes. If no provider is configured, a compatible browser with an already installed LanguageModel can generate drafts locally. Otherwise manual entry remains available.
4. Redeploy after changing server variables. The footer indicates which storage backend is active.

## Draft with AI

Sign in as Creator, choose Draft with AI and enter sample notes such as “Please provide a laptop with 16 GB RAM for local development.” Generate draft sends just the notes and extraction instructions to the indicated model. The model can suggest only title and description. Preview the suggestion before applying it. Saving a draft and submitting it are separate actions. The server validates all drafts, assigns the owner and controls status changes.

## Optional integration checks

Use exported shell variables or pass --env-file=.env.local to Node before --import. These commands are separate from npm test.

- `node --import tsx scripts/verify-ai.ts` makes one real provider call with synthetic notes when configured. Usage charges may apply.
- `node --import tsx scripts/verify-db.ts` requires a disposable PostgreSQL DATABASE_URL. It applies schema.sql, simulates competing decisions, verifies the result through a separate connection and removes the test row.

Use sample data only. For a public service add individual accounts, rate limits, spending limits for model calls and data retention controls before onboarding real users.


## Live review

Writes and pg_notify run in the same transaction. PostgreSQL delivers notifications only on commit. A dedicated LISTEN connection receives them across server instances. For Neon the app derives the direct hostname from the pooled URL. Set DIRECT_DATABASE_URL for other transaction poolers. Local memory mode uses an in-process listener.

The signed-in /api/events route streams invalidations over Server-Sent Events. Each browser reads its own authorized view again. Draft-only changes signal Creator sessions. Streams reconnect periodically to fit serverless time limits and refresh on reconnect or focus. No request details travel in event messages.

With an initialized PostgreSQL database, exported credentials and a production build, run `node scripts/verify-live.mjs` to test both roles and the anonymous access check. It emits a notification without changing any rows.
