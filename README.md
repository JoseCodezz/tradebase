# Tradebase

**A sales pipeline and job tracker built for roofing and trade contractors.**
Live in production for Safe Home Roofing at [app.safehomeroofs.com](https://app.safehomeroofs.com), where it replaced a paid job-tracking platform (AccuLynx).

![Today view](docs/screenshots/today.png)

## Why it exists

I sell roofing in the field, and I kept seeing the same failures with the big contractor CRMs:

- **They're too heavy.** Office staff never fully learn them, so they stop being kept up to date.
- **Reps skip data entry,** so the owner can't tell who owns which job.
- **Leads go cold.** Nothing tells anyone *who to call today*.

Tradebase is built around one idea: **every lead always has a next step.** Each job lives in a single record that grows from first call to final payment, and the app decides the follow-ups automatically.

## Features

| | |
|---|---|
| **Today** | The calls due and overdue, one tap to mark a call done and note how it went, today's appointments, which reps are behind, and what's been sold and collected this month |
| **Pipeline** | Drag-and-drop board: New → Contacted → Appointment → Estimate sent → Sold → Scheduled → In progress → Completed → Paid (plus Lost, with a reason) |
| **Lead record** | Contact info, assigned rep, follow-up checklist, notes timeline, photos (before / damage / during / after), payments, crew assignment with pay owed and paid out, scope of work |
| **Automatic follow-ups** | A first-call task on every new lead, then follow-ups on days 1, 3, 7, 10 and 14 after an estimate goes out (editable). They close automatically when the job is sold or lost |
| **Lead intake** | Website form submissions and Meta lead ads become CRM leads automatically through database triggers |
| **Team & stats** | Per rep: leads, estimates, sold, close rate, revenue, collected, overdue follow-ups. Breakdown by lead source. Invite teammates by email with a role |
| **Roles** | Owner, Office, Sales rep, Crew. Crew members see only the jobs assigned to them, never payments or other leads |
| **Mobile** | Installable to a phone's home screen as an app (web app manifest + touch icons), with a bottom tab bar for reps in the field |

<p>
  <img src="docs/screenshots/pipeline.png" width="68%" alt="Pipeline board" />
  &nbsp;
  <img src="docs/screenshots/mobile.png" width="26%" alt="Mobile view" />
</p>

## Architecture

```
React + TypeScript (Vite)  ──►  Supabase
  Cloudflare Workers             ├─ PostgreSQL: 9 core tables, row-level security on every table
  (static assets, SPA)           ├─ Triggers: follow-up automation, activity log, lead intake
                                 ├─ Auth: email/password, invite links
                                 ├─ Storage: job photos
                                 └─ Edge Function: invite-member (Deno)
```

- **Multi-tenant by design.** Every row belongs to an `organization`. Access is decided by `memberships` (role per company), and the checks live in the database (`is_member`, `is_staff`, `can_see_lead`, `is_assigned`). A new company can sign up and get its own private workspace without any code changes.
- **Security is enforced in Postgres, not just the UI.** There are 24 row-level security policies across the schema and storage buckets. Helper functions are locked down so the client can't call them directly (`0003_lock_down_functions.sql`).
- **Business logic runs in triggers.** Moving a lead between stages creates or closes its follow-ups, and every change and payment is written to an activity timeline. The rules work the same no matter which client makes the change.
- **Demo mode.** With no `.env`, the app runs entirely in the browser on sample data, using a backend that mirrors the database triggers. Anyone can try it without a Supabase project.

## Tech stack

**Frontend:** React 19, TypeScript, Vite, React Router · **Backend:** Supabase (PostgreSQL, Auth, Storage, Edge Functions) · **Hosting:** Cloudflare Workers, auto-deployed from `main` · **CI:** GitHub Actions (type-check, lint, build)

## Run it locally

```bash
npm install
npm run dev        # no .env → demo mode: sign in with any email and password
```

To connect a real database, copy `.env.example` to `.env` and add your Supabase project URL and publishable (anon) key. Then run the files in `supabase/migrations/` in order. Never put the `service_role` key in `.env`.

## Project layout

```
src/
  pages/        Today, Pipeline, Leads, Team, CrewJobs, Login, Onboarding
  components/   LeadDrawer, AddLead, FollowupItem, LostReason
  lib/          api.ts (Supabase backend), demo.ts (in-browser backend), store.tsx, types.ts
supabase/
  migrations/   schema, RLS policies, triggers, storage
  functions/    invite-member edge function
  clients/      per-company setup (e.g. website and Meta lead intake)
```

## Deployment

Pushes to `main` deploy automatically to Cloudflare (`wrangler.jsonc`, worker `safehome-crm`). Pull requests run CI first.

## Roadmap

- Text alert to the assigned rep when a new lead arrives
- Text and email reminders when follow-ups are due
- Branding colors and logo per company
- Hide job prices from crew at the database level (today they're hidden in the app only)
- Move intake from database triggers to a per-company webhook endpoint, so each company can run on its own database

## Built with

Designed by me from real sales workflows. Developed with agentic AI tooling (Claude): I wrote the specs and directed, reviewed and tested the implementation.
