# HackMatch — Week 2 Progress Report

**Phase:** Core data and team setup  
**Project:** Hackathon Team Matcher Using Skill-Based Profile Matching

## Week 2 goal

Turn the Week 1 homepage and project setup into a working starting point: connect MongoDB, let students manage profiles, list and review hackathons, create teams, and show which skills a team still needs.

## Completed

### 1. MongoDB and project data

- Connected the Node.js/Express backend to MongoDB using Mongoose.
- Added Student, Hackathon, Team and Invitation data structures, with field validation and indexes.
- Kept `/api/health` as a simple check of whether the database is connected.
- Checked the live local database on 16 November 2026: the API returned `status: ok` and `database: connected`.
- Confirmed the local database contains 12 clearly marked demo students and 5 approved demo hackathons. Demo cleanup targets only records marked `isDemo: true`.

### 2. Accounts and student profiles

- Added student registration and login with hashed passwords and signed login tokens.
- Added protected profile viewing and editing for student name, college year, branch, bio, skills, interests, preferred roles, availability and project examples.
- Added public student profile viewing without exposing private account fields.
- Added student/admin role checks and an admin seed command; public registration cannot assign the admin role.

### 3. Hackathons

- Added event listing, detail pages, search/filtering and student submissions.
- Student-submitted hackathons wait for admin approval; approved events appear in the public list.
- Added admin review actions and validation for event dates, team sizes and registration links.

### 4. Teams and skill coverage

- Added team creation, editing, deletion and team pages using the existing model fields: `eventId`, `leaderId`, `members`, `maxSize`, `requiredSkills` and `projectDescription`.
- The signed-in student becomes the team leader. Server checks prevent invalid team sizes and duplicate team membership for an event.
- Skill names are normalized so variants such as `node js`, `NodeJS` and `Node.js` count as the same skill.
- Team pages show covered and missing required skills.

### 5. Requirement Analyzer

- Added keyword-based project suggestions that work without an AI key.
- Students can review skill and role suggestions and choose what to add. Suggestions are not saved until the leader saves the team form.
- Added an optional AI path, which stays inactive until its settings are supplied. If the AI request fails, keyword suggestions remain available.

## Verification

- Backend test suite: **54 passed, 0 failed**.
- Frontend lint: passed.
- Frontend production build: passed.
- Live API check: `{"status":"ok","service":"hackmatch-api","database":"connected"}`.
- Local demo data check: 12 demo students and 5 approved demo hackathons.

## What is still later work

The Invitation schema exists, but invitation routes and accept/decline actions are not implemented. Ranked student-to-team matching, chat, shared tasks and reviews are also later features. The AI suggestions do not run until an AI provider key and model are configured; the keyword analyzer is the working default.

## Week 2 completion

**Week 2 is complete for the agreed foundation and team setup scope.** The database, accounts, profiles, hackathon review flow, team creation, skill coverage and no-key Requirement Analyzer are implemented and verified. Later matching and collaboration features remain outside this week's scope.
