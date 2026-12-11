import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Student from "../src/models/Student.js";
import Hackathon from "../src/models/Hackathon.js";
import Team from "../src/models/Team.js";
import Invitation from "../src/models/Invitation.js";
import JoinRequest from "../src/models/JoinRequest.js";
import Task from "../src/models/Task.js";
import Rating from "../src/models/Rating.js";
import { validateHackathonInput } from "../src/utils/hackathonValidation.js";

const objectId = () => new mongoose.Types.ObjectId();
const validHackathon = () => new Hackathon({
  name: "Example event",
  startDate: "2030-06-10",
  endDate: "2030-06-11",
  registrationDeadline: "2030-06-01",
  teamSizeMin: 2,
  teamSizeMax: 4,
  registrationLink: "https://example.com/event",
});

test("Student lowercases email and hides password hashes by default", () => {
  const student = new Student({ fullName: "Fake Student", email: "DEMO@example.com" });
  assert.equal(student.email, "demo@example.com");
  assert.equal(Student.schema.path("passwordHash").options.select, false);
  assert.equal(student.role, "student");
  assert.equal(student.isDemo, false);
});

test("Student travel preference fields validate supported choices", async () => {
  const student = new Student({ fullName: "Traveler", email: "travel@example.com", participationModes: ["online", "hybrid"], travelPreference: "state", preferredLocations: ["Pune"], canContributeToCosts: true });
  await student.validate();
  assert.equal(student.canContributeToCosts, true);
  const invalid = new Student({ fullName: "Traveler", email: "travel2@example.com", participationModes: ["office"] });
  await assert.rejects(invalid.validate(), (error) => Boolean(error.errors["participationModes.0"]));
});

test("Hackathon accepts city, state and country fields", async () => {
  const event = validHackathon();
  event.city = " Pune "; event.state = " Maharashtra "; event.country = " India ";
  await event.validate();
  assert.equal(event.city, "Pune");
  assert.equal(event.state, "Maharashtra");
  assert.equal(event.country, "India");
});

test("Hackathon rejects an end date that is not after its start date", async () => {
  const event = validHackathon();
  event.endDate = event.startDate;
  await assert.rejects(event.validate(), (error) => Boolean(error.errors.endDate));
});

test("Hackathon rejects late registration deadlines and reversed team sizes", async () => {
  const event = validHackathon();
  event.registrationDeadline = "2030-06-12";
  event.teamSizeMin = 5;
  event.teamSizeMax = 3;
  await assert.rejects(event.validate(), (error) => Boolean(error.errors.registrationDeadline && error.errors.teamSizeMax));
});

test("Hackathon only accepts an http or https registration link", async () => {
  const event = validHackathon();
  event.registrationLink = "javascript:alert(1)";
  await assert.rejects(event.validate(), (error) => Boolean(error.errors.registrationLink));
});

test("Hackathon problem statements are limited, plain text, and store normalized suggested skills", async () => {
  const event = validHackathon();
  event.problemStatements = [{ title: "  Build accessible maps  ", description: "Help students find routes.", suggestedSkills: [" node js ", "NodeJS", "reactjs"] }];
  await event.validate();
  assert.equal(event.problemStatements[0].title, "Build accessible maps");
  assert.deepEqual(event.problemStatements[0].suggestedSkills, ["Node.js", "React"]);
  const tooMany = validHackathon();
  tooMany.problemStatements = Array.from({ length: 21 }, (_, index) => ({ title: `Problem ${index + 1}` }));
  await assert.rejects(tooMany.validate(), (error) => Boolean(error.errors.problemStatements));
});

test("problem statement inputs reject HTML and links and normalize skill aliases", () => {
  const base = { title: "Event", mode: "online", startDate: "2030-06-10", endDate: "2030-06-11", teamSizeMin: 2, teamSizeMax: 4 };
  const valid = validateHackathonInput({ ...base, problemStatements: [{ title: "Accessible travel", description: "Map safe routes", suggestedSkills: ["node js", "NodeJS", "reactjs"] }] });
  assert.deepEqual(valid.problemStatements[0].suggestedSkills, ["Node.js", "React"]);
  assert.throws(() => validateHackathonInput({ ...base, problemStatements: [{ title: "<b>Bad</b>" }] }), /plain text/);
  assert.throws(() => validateHackathonInput({ ...base, problemStatements: [{ title: "https://example.test" }] }), /plain text/);
});

test("Team requires its leader in members and keeps the team within maxSize", async () => {
  const leaderId = objectId();
  const team = new Team({
    eventId: objectId(),
    leaderId,
    members: [objectId(), objectId()],
    maxSize: 2,
  });
  await assert.rejects(team.validate(), (error) => Boolean(error.errors.members));

  team.members = [leaderId, objectId(), objectId()];
  await assert.rejects(team.validate(), (error) => Boolean(error.errors.members));
});

test("Team defaults its member list to the leader and sets the planned size", async () => {
  const leaderId = objectId();
  const team = new Team({
    eventId: objectId(),
    leaderId,
  });
  await team.validate();
  assert.equal(team.maxSize, 4);
  assert.equal(team.members.length, 1);
  assert.ok(team.members.some((memberId) => memberId.equals(leaderId)));
});

test("Team uses the hackathon in its unique student membership index", () => {
  assert.equal(Team.schema.path("problemStatementId").options.immutable, true);
  assert.ok(Team.schema.indexes().some(([keys, options]) => keys.eventId === 1 && keys.members === 1 && options.unique && options.name === "unique_student_team_per_hackathon"));
});

test("Invitation has the requested fields and three indexes", () => {
  const invite = new Invitation({ teamId: objectId(), eventId: objectId(), invitedStudentId: objectId(), invitedById: objectId() });
  assert.equal(invite.status, "pending");
  assert.ok(invite.expiresAt instanceof Date);
  assert.ok(invite.expiresAt.getTime() > Date.now());
  assert.equal(Invitation.schema.path("message").options.maxlength, 300);
  const pendingIndex = Invitation.schema.indexes().find(([keys, options]) =>
    keys.teamId === 1 && keys.invitedStudentId === 1 && options.unique,
  );
  assert.ok(pendingIndex);
  assert.deepEqual(pendingIndex[1].partialFilterExpression, { status: "pending" });
  assert.ok(Invitation.schema.indexes().some(([keys]) => keys.invitedStudentId === 1 && keys.status === 1));
  assert.ok(Invitation.schema.indexes().some(([keys]) => keys.teamId === 1 && keys.status === 1));
});

test("JoinRequest has expiry defaults and a pending-only unique index", () => {
  const joinRequest = new JoinRequest({ teamId: objectId(), eventId: objectId(), studentId: objectId() });
  assert.equal(joinRequest.status, "pending");
  assert.ok(joinRequest.expiresAt instanceof Date);
  assert.ok(joinRequest.expiresAt.getTime() > Date.now());
  assert.equal(JoinRequest.schema.path("message").options.maxlength, 300);
  const pendingIndex = JoinRequest.schema.indexes().find(([keys, options]) =>
    keys.teamId === 1 && keys.studentId === 1 && options.unique,
  );
  assert.ok(pendingIndex);
  assert.deepEqual(pendingIndex[1].partialFilterExpression, { status: "pending" });
  assert.ok(JoinRequest.schema.indexes().some(([keys]) => keys.studentId === 1 && keys.status === 1));
  assert.ok(JoinRequest.schema.indexes().some(([keys]) => keys.teamId === 1 && keys.status === 1));
});

test("Task validates the requested fields and has team/status and assignee/status indexes", async () => {
  const task = new Task({ teamId: objectId(), createdById: objectId(), title: " Build the API " });
  await task.validate();
  assert.equal(task.title, "Build the API");
  assert.equal(task.status, "todo");
  assert.equal(Task.schema.path("title").options.maxlength, 100);
  assert.equal(Task.schema.path("description").options.maxlength, 500);
  assert.ok(Task.schema.indexes().some(([keys]) => keys.teamId === 1 && keys.status === 1));
  assert.ok(Task.schema.indexes().some(([keys]) => keys.assigneeId === 1 && keys.status === 1));
  const invalid = new Task({ teamId: objectId(), createdById: objectId(), title: " " });
  await assert.rejects(invalid.validate(), (error) => Boolean(error.errors.title));
});

test("Rating validates teammate feedback fields and has unique team-author-recipient and recipient indexes", async () => {
  const rating = new Rating({ teamId: objectId(), fromStudentId: objectId(), toStudentId: objectId(), score: 4, comment: "  Great teammate  " });
  await rating.validate();
  assert.equal(rating.comment, "Great teammate");
  assert.equal(Rating.schema.path("comment").options.maxlength, 300);
  const indexes = Rating.schema.indexes();
  assert.ok(indexes.some(([keys, options]) => keys.teamId === 1 && keys.fromStudentId === 1 && keys.toStudentId === 1 && options.unique));
  assert.ok(indexes.some(([keys]) => keys.toStudentId === 1));
  const invalid = new Rating({ teamId: objectId(), fromStudentId: objectId(), toStudentId: objectId(), score: 5.5 });
  await assert.rejects(invalid.validate(), (error) => Boolean(error.errors.score));
});
