# HackMatch

**HackMatch — Hackathon Team Matcher Using Skill-Based Profile Matching** is a college minor project that helps students find teammates with useful skills, interests and availability, then coordinate work for a hackathon project.

## Project progress by week

| Week | Planned work | Current progress |
|---|---|---|
| **1 — Foundation** | Finalize requirements, review reference products, set up the project and create the homepage. | **Implemented.** React/Vite frontend, Express API foundation, neo-brutal homepage, initial Git setup, requirements notes and database plan are present. |
| **2 — Accounts and profiles** | Add authentication, student profiles and project showcase. | **Implemented.** Registration/login, JWT-protected pages, student/admin roles, editable profiles, skill normalization, interests, availability and project experience are in place. |
| **3 — Hackathons and requirements** | Add hackathon listings, project requirements and the initial Requirement Analyzer. | **Implemented.** Students can submit hackathons for admin review; approved events can be browsed and filtered. Teams can record project descriptions and required skills. Keyword-based suggestions work without an AI key; the optional AI path requires configuration. |
| **4 — Matching and team formation** | Add skill-based matching, skill coverage, candidate preview, invitations and team formation. | **Implemented.** The rule-based matching engine ranks candidates with reasons; teams show skill coverage; leaders can preview candidates and send invitations; students can request to join teams and leaders can respond. Public student profiles and optional event travel/location compatibility are also available. |
| **5 — Team collaboration** | Add a manual task board, ratings, comments and dashboard integration. | **Implemented.** Team task board, task assignment/status/deadlines, teammate ratings/comments and student/admin dashboards are present. |
| **6 — Evaluation and release preparation** | Evaluate matching and AI results, test the application, fix issues, deploy and prepare final documentation. | **In progress.** The matching evaluator is complete and the app is deployed to Render. The API health check reports a connected database. Admin sign-in, a clearly labeled demo hackathon, the public listing, and signup/login/profile-save checks were confirmed. Team creation and the remaining live workflows still need verification. |

Week reports are snapshots from the time they were written; this table reflects the current implementation. See [Week 1 report](WEEK1_REPORT.md) and [Week 2 report](WEEK2_REPORT.md) for the original phase notes.

## Main features

- Student registration and login with password hashing and JWT authentication.
- Student profiles with skills, interests, preferred roles, availability and project examples.
- Public student profiles with safe public links, teammate-only contact email and privacy-aware rating summaries.
- Public profile pages that omit private account information.
- Hackathon browsing, search and filtering, student submissions, and admin approval/rejection.
- Team creation and editing, required project skills, member management and coverage of missing skills.
- Shared skill normalization so labels such as `node js`, `NodeJS` and `Node.js` are compared as the same skill.
- Requirement Analyzer with keyword suggestions and an optional configured AI provider.
- Rule-based teammate matching with score breakdowns and human-readable reasons.
- Optional event compatibility based on participation mode, location and travel preferences; it does not affect matching scores.
- Candidate preview, team invitations, join requests and responses.
- Shared team task boards, teammate ratings/comments and role-specific dashboards.

## Matching evaluation

Run the in-memory evaluation from `backend/`:

```sh
npm run evaluate
```

It does not connect to MongoDB or write to a database. It runs 10 hand-written sample scenarios and writes [the evaluation report](docs/evaluation-results.md). The current 60/20/20 weighting reached 88.9% top-1 accuracy and 100% top-3 accuracy on the scenarios with an expected candidate. One scenario's expected student ranked second. Other tested weights performed better on top-1 in this small sample, so these results are a project exercise, not proof that the current weights are best. The scenarios are hand-made and are not a user study.

## Technology

- **Frontend:** React, Vite, React Router, Bootstrap and CSS
- **Backend:** Node.js and Express
- **Database:** MongoDB with Mongoose
- **Authentication:** bcrypt password hashing and JWT
- **Testing:** Node.js built-in test runner and ESLint
- **Source control:** Git

## Project layout

```text
backend/
  scripts/       Matching evaluation and demo data scripts
  src/models/    Mongoose data structures
  src/routes/    Authentication, profiles, hackathons, teams and collaboration APIs
  src/services/  Matching, dashboard, task and other application logic
  test/          Backend tests
docs/            Requirements, database plan and matching evaluation report
frontend/        React/Vite pages, components, styles and frontend configuration
WEEK1_REPORT.md  Foundation-phase progress snapshot
WEEK2_REPORT.md  Core data and team setup progress snapshot
```

## Run locally

Use Node.js 20 or newer. Install dependencies and start the frontend and backend in separate terminals:

```sh
cd frontend
npm install
npm run dev
```

```sh
cd backend
npm install
npm run dev
```

Create `backend/.env` from `backend/.env.example` and fill in local values such as the MongoDB connection string and JWT secret. Keep real credentials in `.env`; do not commit them. The frontend normally runs at `http://localhost:5173` and the API at `http://localhost:5000`.

Check the API and database health at `http://localhost:5000/api/health`.

## Prepare and deploy on Render

The repository includes a root-level [`render.yaml`](render.yaml) Blueprint for a free
Render static site (frontend) and web service (API). The API and frontend URLs are wired
together by the Blueprint, and React Router paths are rewritten to the frontend entry page.
The free API service may sleep when idle, so its first request after a quiet period can take
longer.

Before creating the Blueprint in Render:

1. Push this repository to GitHub and connect it to Render as a Blueprint. Render will detect
   `render.yaml` and create the frontend and API services.
2. Create a MongoDB Atlas database and database user. Add the hosted API's network access to
   the Atlas IP access list, then copy the database connection string.
3. When Render asks for `MONGODB_URI`, provide that connection string. Keep database passwords
   and `JWT_SECRET` in Render's environment settings; never add them to Git.
4. Wait for both services to finish deploying. Open the frontend URL, then check
   `https://<api-service>/api/health` reports `status: "ok"` and `database: "connected"`.
5. Test registration/login and the main student/admin workflows using non-sensitive demo data.

The Blueprint creates a generated JWT secret. It does not create an administrator or copy any
local database data. Configure and seed an admin only when ready, using a strong password and
the backend's `seed:admin` script. Do not run demo seed or clear scripts against a database
containing real user data.

Render's free services are intended for testing and hobby projects, with usage limits and
possible idle spin-down. Review [Render's current free-plan limits](https://render.com/docs/free)
before relying on the deployment.

### Current live deployment

- **Frontend:** [https://hackmatch-web.onrender.com](https://hackmatch-web.onrender.com)
- **Backend health:** [https://hackmatch-api-l09a.onrender.com/api/health](https://hackmatch-api-l09a.onrender.com/api/health)
- **Confirmed:** The backend health check reports MongoDB connected. Admin sign-in works. A synthetic event named **HackMatch Demo Hackathon - TEST DATA** is approved and appears on the live Hackathons page and Create Team form. Signup, student login, and profile save/read-back also worked for synthetic test accounts.
- **Team creation check:** The first attempt was rejected because this event requires a problem statement selection. The correct statement has been identified. Further auth/API retries then hit a temporary HTTP 429 rate limit, so team creation has not yet been confirmed.
- **Test data:** The hosted database contains the clearly labeled demo event and three synthetic student accounts named **HackMatch Release Test Student** from smoke-test attempts. The rejected, rate-limited signup did not create another account. The test records have been left in place.
- **Still to verify:** Team creation/read-back, joining or inviting teammates, and other core live workflows. Retry team creation after the auth rate limit resets, selecting **Build a campus collaboration app** on the demo event.

## Checks and demo data

From `backend/`:

```sh
npm test
npm run evaluate
npm run check:ai
npm run seed
npm run seed:clear
```

The seed command creates clearly marked fake demo students and hackathons. The clear command removes only demo records. Seed commands refuse to run in production.

From `frontend/`:

```sh
npm run lint
npm run build
```

The latest automated project checks completed with 165 backend tests passing, and frontend lint and build passing. The live checks above are API/browser smoke checks; team creation and later workflows remain unverified.

## Remaining Week 6 work

1. Add an approved hackathon to the production database.
2. Test sign-up/login, profile saving, hackathon publishing, team creation and key team workflows on the live site.
3. Resolve any issues found during those checks.
4. Finish the submission evidence with live test results and screenshots or a demo walkthrough.
