# HackMatch MongoDB Plan and Current Models

This document records the current Mongoose models and explains which app features use them. Some future workflows have a data structure ready but do not yet have API routes.

## Collections

### `students`

| Field | Suggested type | Purpose |
| --- | --- | --- |
| `fullName` | string | Student's display name |
| `email` | string, unique | Account and contact identifier |
| `passwordHash` | string, hidden by default | Password hash only; never store a plain password |
| `role` | `student` or `admin` | Account permission level; defaults to `student` |
| `isDemo` | boolean | Marks generated sample records for safe cleanup |
| `college`, `year`, `branch` | string / number | Basic student details |
| `homeCity`, `homeState`, `country` | strings | Public location for event compatibility |
| `bio`, `linkedinUrl` | strings | Public introduction and safe HTTPS link |
| `skills` | array of strings | Declared technical and non-technical skills |
| `interests` | array of strings | Project and hackathon interests |
| `preferredRoles` | array of strings | Roles the student wants to take |
| `participationModes`, `travelPreference`, `preferredLocations`, `canContributeToCosts` | array / enum / array / boolean | Event participation and travel preferences; compatibility only, never matching score |
| `availability` | `available` or `busy` | Whether the student is currently open to teammates |
| `projects` | array of subdocuments | Project title, description, technologies, contribution and public links |
| `createdAt`, `updatedAt` | dates | Record timestamps |

### `hackathons`

Fields include `name`, `organizer`, `description`, `themes`, `requiredSkills`, `problemStatements`, `mode` (online, in-person or hybrid), `location`, `city`, `state`, `country`, `startDate`, `endDate`, `teamSizeMin`, `teamSizeMax`, `registrationLink`, `registrationDeadline`, `createdBy`, `reviewedBy`, `reviewedAt`, `rejectionReason`, `source`, `originalEmailText`, `isDemo` and `status`. Status is `pending`, `approved` or `rejected`; new events default to `pending`. `registrationLink` is the one registration-link field.

`problemStatements` has at most 20 subdocuments. Each has its own stable `_id`, a required trimmed title (1–120 characters), an optional plain-text description (up to 1,000 characters), and up to 10 suggested skills normalized by the shared skill helper. Events with no problem statements continue to support general teams.

Event details will initially be entered manually. The app will link to the organiser's registration page; it will not synchronize external registration data.

### `teams`

Current fields include `eventId`, `problemStatementId` (optional, immutable after creation), `leaderId`, `members` (including the leader), `name`, `projectDescription`, `requiredSkills`, `maxSize`, `lookingForMembers`, `status` and timestamps. These are the names used by current API code. New code must not introduce duplicate legacy fields such as `memberIds` or `capacity`.

For a hackathon with problem statements, a newly created team must select one statement belonging to that event. For an event with none, the team uses `problemStatementId: null`, shown as a general team. Existing general teams remain general if an event later adds problem statements. The selected problem labels the challenge but does not create an extra membership allowance.

### Invitation model and later workflow collections

- `invitations`: `team`, `hackathon`, `from`, `to`, `message`, `status` (pending, accepted, declined, cancelled) and timestamps. A partial unique index allows only one pending invitation for a team and recipient.
- `tasks`: `teamId`, `title`, `description`, `assigneeId`, `dueDate`, `status` (To Do, In Progress, Done) and timestamps.
- `reviews`: `eventId`, `teamId`, `reviewerId`, `reviewedStudentId`, `rating`, `comment` and `createdAt`. A later unique index should prevent duplicate reviews from one reviewer to the same student for an event.

## Relationships and validation

- One student may lead or join only one team per hackathon, regardless of the selected problem statement.
- A team belongs to one hackathon and has one leader plus accepted student members.
- Invitations do not create membership. Only an accepted invitation adds a member.
- Tasks belong to one team; an assignee must be an accepted member of that team.
- Reviews must be between actual teammates after the event, and a student cannot review themself.
- Useful indexes include unique normalized student email; hackathon dates/status; team event/status; a unique team index on `(eventId, members)` to enforce one team per hackathon; invitation team/receiver/status; and review event/reviewer/reviewed student.
- If an existing database has the temporary problem-slot index, from `backend/` run `npm run migrate:team-problem-slot-index`. It replaces that index with the one-team-per-hackathon index and does not edit team documents.

## Security and data handling

- Student passwords are hashed with bcrypt; plain passwords are never stored.
- Keep MongoDB credentials in local environment configuration and out of Git.
- Validate ownership and team membership in the backend before changing invitations, tasks or reviews.
- Collect only profile information needed for team formation; profile skills and contributions are self-declared.

## Earlier Week 1 boundary

Week 1 added only the Express health endpoint and placeholder `MONGODB_URI` configuration. At that time the API did not connect to MongoDB; schemas, indexes, authentication and data operations were later work.

## Week 2 implementation status

- The backend uses Mongoose to connect to the database named in `MONGODB_URI`.
- Student, hackathon, team and invitation schemas are defined in `backend/src/models/` and registered when the API starts.
- Authentication, profile, hackathon and team routes are implemented. The UI supports these workflows, including hackathon moderation and team skill coverage.
- Field checks cover event dates and links, team membership and size, profile values, and submitted required skills.
- `backend/src/utils/skills.js` standardizes skill names using shared aliases. Existing saved skills are normalized when read; new values are saved with canonical labels.
- `npm run seed` creates fake demo records; `npm run seed:clear` removes only records marked `isDemo: true`. Both commands refuse to run in production. The local database was checked and contains 12 demo students and 5 approved demo hackathons.
- The `/api/health` endpoint checks MongoDB connectivity. The API returned a healthy database status during the Week 2 check.
- A local `backend/.env` is ignored by Git. Keep real credentials there and use `.env.example` only as a placeholder template.

The Invitation model and its pending-only uniqueness index are ready, but invitation API routes and accept/decline actions remain future work. Ranked matching, chat, shared tasks and reviews are also later features.
