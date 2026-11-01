# HackMatch

**Hackathon Team Matcher Using Skill-Based Profile Matching** is a college minor project for helping students find hackathon teammates whose skills, interests and availability suit a project.

## Week 1 status

Week 1 established the frontend, project structure, initial Express API and database plan. The homepage team options are still previews. Authentication, profile/event/team API routes, matching, invitations, tasks and reviews are **not implemented**.

## Week 2 status

MongoDB is connected locally through Mongoose. Student, Hackathon, Team and Invitation schemas and indexes are registered when the backend starts. The `/api/health` route still reports database connectivity. The schemas describe what data should look like, but there are not yet feature API routes or frontend forms to save and retrieve records.

The backend also has a skill-name normalizer, unit tests, and safe demo-data commands. The seed command has been run locally and created 12 demo students plus 5 approved demo hackathons. The clear command removes only those records marked `isDemo: true`.

## Technology

- Frontend: React, Vite, Bootstrap and CSS
- Backend: Node.js and Express
- Planned database: MongoDB
- Source control: Git and GitHub

## Project layout

```text
backend/       Express API and health endpoint
docs/          Week 1 requirements, survey and database plan
frontend/      React/Vite homepage
WEEK1_REPORT.md
```

## Setup

Use Node.js 20 or newer. Install the frontend and backend dependencies in separate terminals:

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

Before starting the backend, copy its sample settings to a local environment file and replace the MongoDB placeholder with your own connection string. In PowerShell run `Copy-Item .env.example .env`; on macOS/Linux run `cp .env.example .env`. Keep the real connection string in `backend/.env`; never commit it.

The frontend opens at the URL printed by Vite (usually `http://localhost:5173`). The API listens at `http://localhost:5000` by default. Verify it at `http://localhost:5000/api/health`.

## Frontend checks

From `frontend/`, run `npm run lint` and `npm run build`.

## Backend helpers

From `backend/`, run `npm test` for the unit tests, `npm run seed` to create fake demo students and hackathons, or `npm run seed:clear` to remove only records marked `isDemo: true`. The seed commands refuse to run when `NODE_ENV=production`.

## Configuration

`backend/.env.example` contains a local port and a placeholder for `MONGODB_URI`. Copy it to `backend/.env` and replace the placeholder. Never commit `.env` or put real credentials in source code.

See [WEEK1_REPORT.md](WEEK1_REPORT.md), [week 1 requirements and survey](docs/week-1-requirements-and-survey.md), and the [database plan](docs/database-plan.md).
