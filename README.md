# HackMatch

**Hackathon Team Matcher Using Skill-Based Profile Matching** is a college minor project for helping students find hackathon teammates whose skills, interests and availability suit a project.

## Week 1 status

Week 1 established the React/Vite project, public homepage, initial Express API, Git configuration and database plan. See [WEEK1_REPORT.md](WEEK1_REPORT.md) for that phase's report.

## Week 2 status — complete

The app is now a working MERN foundation rather than a homepage-only preview:

- MongoDB connects through Mongoose. The health endpoint reports the live database connection.
- Student accounts use hashed passwords, JWT login, protected routes, and student/admin roles.
- Students can save profiles with normalized skills, interests, preferred roles, availability and project experience.
- Students can browse approved hackathons and submit events for admin review.
- Students can create and edit teams. The team page compares member skills with required skills and explains what is covered or missing.
- The Requirement Analyzer suggests skills and roles from keywords without an AI key. Its optional AI path is ready but inactive until configured; suggestions are saved only when the leader submits the team form.
- Student, Hackathon, Team and Invitation data structures are defined. Invitation actions, matching and collaboration tools remain later-phase work.
- Backend tests pass, and frontend lint and production build pass.

The local MongoDB check returned 12 demo students and 5 approved demo hackathons. `npm run seed:clear` removes only records marked `isDemo: true`.

## Technology

- Frontend: React, Vite, Bootstrap and CSS
- Backend: Node.js and Express
- Database: MongoDB with Mongoose
- Source control: Git and GitHub

## Project layout

```text
backend/       Express API, models, services and tests
docs/          Project requirements, survey and database plan
frontend/      React/Vite application
WEEK1_REPORT.md
WEEK2_REPORT.md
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

See [WEEK1_REPORT.md](WEEK1_REPORT.md), [WEEK2_REPORT.md](WEEK2_REPORT.md), [week 1 requirements and survey](docs/week-1-requirements-and-survey.md), and the [database plan](docs/database-plan.md).
