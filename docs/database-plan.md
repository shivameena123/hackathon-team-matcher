# HackMatch MongoDB Plan and Current Models

The fields below describe the planned data. The API currently connects to MongoDB and registers the models, but feature-specific create/read/update/delete routes are not implemented.

## Collections

### `students`

| Field | Suggested type | Purpose |
| --- | --- | --- |
| `fullName` | string | Student's display name |
| `email` | string, unique | Account and contact identifier |
| `passwordHash` | string, hidden by default | Password hash only; never store a plain password |
| `role` | `student` or `admin` | Account permission level; defaults to `student` |
| `isDemo` | boolean | Marks generated sample records for safe cleanup |
| `college`, `year` | string / number | Basic student details |
| `skills` | array of strings | Declared technical and non-technical skills |
| `interests` | array of strings | Project and hackathon interests |
| `preferredRoles` | array of strings | Roles the student wants to take |
| `availability` | array of date ranges or event IDs | Events and dates the student can attend |
| `projects` | array of subdocuments | Project title, description, technologies, contribution and public links |
| `createdAt`, `updatedAt` | dates | Record timestamps |

### `hackathons`

Fields include `name`, `organizer`, `description`, `themes`, `requiredSkills`, `mode` (online, in-person or hybrid), `location`, `startDate`, `endDate`, `teamSizeMin`, `teamSizeMax`, `registrationLink`, `registrationDeadline`, `createdBy`, `reviewedBy`, `reviewedAt`, `rejectionReason`, `source`, `originalEmailText`, `isDemo` and `status`. Status is `pending`, `approved` or `rejected`; new events default to `pending`. `registrationLink` is the one registration-link field.

Event details will initially be entered manually. The app will link to the organiser's registration page; it will not synchronize external registration data.

### `teams`

Suggested fields: `eventId`, `leaderId`, `members` (including the leader), `projectName`, `projectDescription`, `requiredSkills`, `interestTags`, `maxSize`, `lookingForMembers`, `status` and timestamps. These canonical fields are the ones new code must use.

### Later workflow collections

- `invitations`: `team`, `hackathon`, `from`, `to`, `message`, `status` (pending, accepted, declined, cancelled) and timestamps. A partial unique index allows only one pending invitation for a team and recipient.
- `tasks`: `teamId`, `title`, `description`, `assigneeId`, `dueDate`, `status` (To Do, In Progress, Done) and timestamps.
- `reviews`: `eventId`, `teamId`, `reviewerId`, `reviewedStudentId`, `rating`, `comment` and `createdAt`. A later unique index should prevent duplicate reviews from one reviewer to the same student for an event.

## Relationships and validation

- One student can create or join teams across different hackathons, but should belong to only one accepted team per event.
- A team belongs to one hackathon and has one leader plus accepted student members.
- Invitations do not create membership. Only an accepted invitation adds a member.
- Tasks belong to one team; an assignee must be an accepted member of that team.
- Reviews must be between actual teammates after the event, and a student cannot review themself.
- Useful initial indexes: unique normalized student email; hackathon dates/status; team event/status; invitation team/receiver/status; and review event/reviewer/reviewed student.

## Security and data handling

- Hash passwords with bcrypt when authentication is implemented; never store plain passwords.
- Keep MongoDB credentials in local environment configuration and out of Git.
- Validate ownership and team membership in the backend before changing invitations, tasks or reviews.
- Collect only profile information needed for team formation; profile skills and contributions are self-declared.

## Earlier Week 1 boundary

Week 1 added only the Express health endpoint and placeholder `MONGODB_URI` configuration. At that time the API did not connect to MongoDB; schemas, indexes, authentication and data operations were later work.

## Current backend foundation

- The backend uses Mongoose to connect to the database named in `MONGODB_URI`.
- Student, hackathon, team and invitation schemas are defined in `backend/src/models/` and registered when the API starts.
- Field checks cover event dates and links, team membership and size, and profile values. Useful indexes are defined with the schemas.
- `backend/src/utils/skills.js` standardizes skill names and has unit tests.
- `npm run seed` creates 12 clearly fake students and 5 approved fake hackathons. `npm run seed:clear` removes only student and hackathon records with `isDemo: true`. Both commands refuse to run in production. The seed command has been run locally; it created 12 demo students and 5 approved demo hackathons.
- The API health route reports whether MongoDB is connected.
- A local `backend/.env` uses the example local MongoDB address and is ignored by Git.

This is still only the database foundation. No profile, hackathon, team or invitation API routes, authentication or frontend data flows have been added. The seed command is optional and safe to repeat for local demo data.
