# Week 1: Requirements and Background Survey

**Project:** Hackathon Team Matcher and Collaboration Platform  
**Team:** Shiva Meena (24UCSE4038) and Sachin Kumar Golia (24UCSE4035)  
**Academic session:** 2026–27

## Problem

Students often find hackathon teammates through friends or group chats. That makes it hard to compare skills, interests and availability, and to see whether a team covers the skills its project needs. After forming a team, members also need a simple way to organise tasks.

## Proposed solution

A responsive web application will help students discover hackathons, maintain profiles, form event teams through invitations, and coordinate project work. A student can create a team around a project idea or mark themselves as looking for a team. Recommendations will explain how a candidate's declared skills relate to the team's missing requirements.

## Initial requirements

### Users and profiles

- Students can register and maintain skills, interests, preferred roles, event availability and previous projects.
- Profiles and project contributions are self-declared in the initial version.
- Students can browse hackathons and follow an official organiser registration link.

### Team formation and matching

- A student can create a team for an event and enter a project description and required skills, or mark themselves as looking for a team.
- Required skills can be selected manually. An AI requirement analyzer may suggest skills and roles; a user reviews and confirms suggestions before saving.
- The matching service first checks event interest, availability, existing membership in the event and team capacity.
- It compares candidate skills with missing team skills and uses an initial weighted score: 60% missing-skill coverage, 20% interest match and 20% relevant project experience.
- Each recommendation includes a plain-language reason. The score is a profile-based fit estimate, not a guarantee of performance.
- A candidate joins only after accepting an invitation. Team size, duplicate invitations and one-team-per-event rules are checked by the backend.
- Team skill coverage and a candidate's hypothetical contribution can be previewed before an invitation; actual coverage changes only after acceptance.

### Team collaboration

- Team members can view the project, accepted members and required-skill coverage.
- Leaders can create tasks, assign members and set deadlines. Members can update task status to To Do, In Progress or Done.
- After an event, actual teammates can leave ratings and comments. Self-reviews and duplicate reviews are disallowed; reviews do not affect the initial matching score.
- Optional AI task breakdown and work allocation is a later extension. A leader reviews suggestions before any tasks are saved.

## Scope boundaries and assumptions

- Hackathon listings will initially be maintained manually.
- The platform will link to organiser registration; it will not submit registrations or synchronise external team data.
- Recommendations depend on students who have registered and on information they declare in their profiles.
- AI may assist with requirement suggestions and, optionally, task drafts in later phases. Core matching and permission rules are planned backend work.
- Testing and evaluation are project activities, not user-facing features.

## Background survey

| Platform | Observed workflow relevant to this project | Takeaway |
| --- | --- | --- |
| [Devpost: Participants page / forming a team](https://help.devpost.com/article/75-participants-page-forming-a-team) | Participants can indicate they are looking for teammates, introduce themselves and contact other participants; team membership is completed through the project team flow. | Keep discovery, expressing interest and confirmed team membership as distinct steps. |
| [Devfolio: Hacker Home Page](https://guide.devfolio.co/docs/guide/introduction) | The guide describes a hackathon discovery page with filters and event details, plus access to event landing pages. | Make event discovery and the organiser's event page easy to reach. |
| [HackerMate](https://www.hackermate.in/) | The product presents skill-based teammate discovery, match explanations and team collaboration in a single workflow. | Highlight missing-skill contribution and explainable recommendations. |

The proposed project combines event discovery with skill-gap recommendations, candidate contribution previews and a lightweight task board for a student-focused workflow.

## Initial architecture and technology

| Part | Initial choice | Responsibility |
| --- | --- | --- |
| Frontend | React, React Router, Bootstrap and CSS | Responsive pages, forms and navigation |
| Backend | Node.js and Express | Week 1 health endpoint; later APIs, matching rules and access checks |
| Database | MongoDB and Mongoose | Profiles, events, teams, invitations, tasks and reviews |
| Authentication | bcrypt and JWT | Password hashing and authenticated requests |
| AI assistance | Pretrained language model API | Optional project-requirement suggestions; credentials stay on the backend |
| Collaboration | Git and GitHub | Source control and team contributions |

The Week 1 deliverable includes the React/Vite frontend scaffold, a public project homepage and a minimal Express health endpoint. MongoDB connectivity and functional account flows are planned for later weeks.

## Week 1 completion checklist

- [x] Consolidate the problem, initial requirements, scope and assumptions.
- [x] Review reference platforms and record the relevant workflows.
- [x] Set up the React/Vite frontend with Bootstrap.
- [x] Build the project homepage with navigation, an overview, workflow steps and feature summaries.
- [x] Add a minimal Express API health route and environment placeholders.
- [x] Document the proposed MongoDB collections and relationships.

## References

- Devpost Help Center. “Participants page / forming a team.” https://help.devpost.com/article/75-participants-page-forming-a-team
- Devfolio Guide. “Hacker Home Page.” https://guide.devfolio.co/docs/guide/introduction
- HackerMate. https://www.hackermate.in/
