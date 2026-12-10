import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import Hackathon from "../src/models/Hackathon.js";
import Invitation from "../src/models/Invitation.js";
import JoinRequest from "../src/models/JoinRequest.js";
import Rating from "../src/models/Rating.js";
import Student from "../src/models/Student.js";
import Task from "../src/models/Task.js";
import Team from "../src/models/Team.js";
import dashboardRoutes from "../src/routes/dashboardRoutes.js";

process.env.JWT_SECRET = "dashboard-route-tests-secret-at-least-32-characters";
const userId = "64c000000000000000000301";
const adminId = "64c000000000000000000302";
const memberId = "64c000000000000000000303";
const eventId = "65c000000000000000000301";
const teamId = "66c000000000000000000301";
const people = [];
const app = express(); app.use(express.json()); app.use("/api", dashboardRoutes);
const server = app.listen(0); let url; let originals; let teams; let events; let invites; let requests; let tasks; let ratings; let limitCalls;
const clone = (value) => value ? structuredClone(value) : null;
function query(value) {
  let current = value;
  return {
    select() { return this; },
    sort(spec) { if (Array.isArray(current) && spec?.dueDate) current = [...current].sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate)); else if (Array.isArray(current) && spec?.createdAt) current = [...current].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)); return this; },
    limit(size) { limitCalls.push(size); if (Array.isArray(current)) current = current.slice(0, size); return this; },
    lean() { return Promise.resolve(clone(current)); },
    then(resolve, reject) { return Promise.resolve(current).then(resolve, reject); },
  };
}
const id = (value) => String(value?._id ?? value);
const hasStatus = (record, filter) => !filter.status || (filter.status.$in ? filter.status.$in.includes(record.status) : filter.status === record.status);
function isValidPending(record, filter, ownerField) {
  return id(record[ownerField]) === id(filter[ownerField]) && hasStatus(record, filter) && (!filter.expiresAt || new Date(record.expiresAt) > filter.expiresAt.$gt);
}
function token(sub = userId) { return jwt.sign({ sub }, process.env.JWT_SECRET); }
async function get(path, { auth = true, sub = userId } = {}) { return fetch(`${url}${path}`, { headers: auth ? { authorization: `Bearer ${token(sub)}` } : {} }); }

before(() => {
  url = `http://127.0.0.1:${server.address().port}`;
  originals = {
    studentFindById: Student.findById, studentFind: Student.find, studentCountDocuments: Student.countDocuments,
    hackathonFind: Hackathon.find, hackathonCountDocuments: Hackathon.countDocuments,
    invitationCountDocuments: Invitation.countDocuments, joinRequestCountDocuments: JoinRequest.countDocuments,
    ratingAggregate: Rating.aggregate,
    taskFind: Task.find, taskAggregate: Task.aggregate, taskCountDocuments: Task.countDocuments,
    teamFind: Team.find, teamDistinct: Team.distinct, teamCountDocuments: Team.countDocuments,
  };
  Student.findById = async (studentId) => people.find((person) => id(person) === id(studentId)) || null;
  Student.find = ({ _id } = {}) => query(people.filter((person) => _id?.$in?.some((studentId) => id(studentId) === id(person))).map((person) => ({ _id: person._id, skills: person.skills })));
  Student.countDocuments = async (filter) => filter.role ? people.filter((person) => person.role === filter.role).length : people.length;
  Hackathon.find = (filter = {}) => query(filter.status ? events.filter((event) => event.status === filter.status) : events.filter((event) => filter._id?.$in?.some((eventIdValue) => id(eventIdValue) === id(event))));
  Hackathon.countDocuments = async ({ status } = {}) => events.filter((event) => !status || event.status === status).length;
  Invitation.countDocuments = async (filter) => invites.filter((invite) => isValidPending(invite, filter, "invitedStudentId")).length;
  JoinRequest.countDocuments = async (filter) => requests.filter((request) => {
    if (filter.studentId) return isValidPending(request, filter, "studentId");
    return filter.teamId?.$in?.some((team) => id(team) === id(request.teamId)) && hasStatus(request, filter) && new Date(request.expiresAt) > filter.expiresAt.$gt;
  }).length;
  Rating.aggregate = async (pipeline) => {
    const receiverId = pipeline[0].$match.toStudentId;
    const received = ratings.filter((rating) => id(rating.toStudentId) === id(receiverId));
    return received.length ? [{ count: received.length, average: received.reduce((sum, rating) => sum + rating.score, 0) / received.length }] : [];
  };
  Task.countDocuments = async (filter) => tasks.filter((task) => id(task.assigneeId) === id(filter.assigneeId) && hasStatus(task, filter) && (!filter.dueDate || (task.dueDate != null && new Date(task.dueDate) < filter.dueDate.$lt))).length;
  Task.find = (filter) => query(tasks.filter((task) => id(task.assigneeId) === id(filter.assigneeId) && hasStatus(task, filter) && task.dueDate != null));
  Task.aggregate = async (pipeline) => {
    const match = pipeline[0].$match;
    const matches = tasks.filter((task) => match.teamId.$in.some((team) => id(team) === id(task.teamId)) && id(task.assigneeId) === id(match.assigneeId) && match.status.$in.includes(task.status));
    const groups = new Map();
    for (const task of matches) groups.set(id(task.teamId), (groups.get(id(task.teamId)) || 0) + 1);
    return [...groups].map(([_id, count]) => ({ _id, count }));
  };
  Team.find = (filter = {}) => {
    if (filter.$or) return query(teams.filter((team) => filter.$or.some((condition) => condition.leaderId && id(team.leaderId) === id(condition.leaderId) || condition.members && team.members.some((member) => id(member) === id(condition.members)))));
    return query(teams.filter((team) => filter._id?.$in?.some((teamIdValue) => id(teamIdValue) === id(team))));
  };
  Team.distinct = async (field, filter) => field === "_id" && filter.leaderId ? teams.filter((team) => id(team.leaderId) === id(filter.leaderId)).map((team) => team._id) : [];
  Team.countDocuments = async ({ status } = {}) => teams.filter((team) => !status || team.status === status).length;
});

after(() => {
  server.close();
  Object.assign(Student, { findById: originals.studentFindById, find: originals.studentFind, countDocuments: originals.studentCountDocuments });
  Object.assign(Hackathon, { find: originals.hackathonFind, countDocuments: originals.hackathonCountDocuments });
  Invitation.countDocuments = originals.invitationCountDocuments;
  JoinRequest.countDocuments = originals.joinRequestCountDocuments;
  Rating.aggregate = originals.ratingAggregate;
  Object.assign(Task, { find: originals.taskFind, aggregate: originals.taskAggregate, countDocuments: originals.taskCountDocuments });
  Object.assign(Team, { find: originals.teamFind, distinct: originals.teamDistinct, countDocuments: originals.teamCountDocuments });
});

beforeEach(() => {
  const now = Date.now();
  const user = { _id: userId, fullName: "Ari Dashboard", role: "student", skills: ["React"], interests: ["Climate"], projects: [{ title: "Green App" }], availability: "available", email: "private@example.com", passwordHash: "secret" };
  const admin = { _id: adminId, fullName: "Admin User", role: "admin", email: "admin@example.com", passwordHash: "admin-secret" };
  const member = { _id: memberId, fullName: "Team Member", role: "student", skills: ["JavaScript"] };
  people.splice(0, people.length, user, admin, member);
  teams = Array.from({ length: 12 }, (_, index) => ({ _id: index === 0 ? teamId : `66c0000000000000000003${String(index + 1).padStart(2, "0")}`, eventId, name: `Team ${index + 1}`, leaderId: userId, members: [userId, memberId], maxSize: 4, status: index === 0 ? "recruiting" : index % 3 === 0 ? "closed" : "full", requiredSkills: ["Node.js"], createdAt: new Date(now - index * 1000) }));
  events = [
    { _id: eventId, name: "Climate Hackathon", status: "approved" },
    ...Array.from({ length: 6 }, (_, index) => ({ _id: `65c0000000000000000004${String(index + 1).padStart(2, "0")}`, name: `Pending ${index + 1}`, organizer: `Org ${index + 1}`, status: "pending", createdAt: new Date(now - index * 1000) })),
    { _id: "65c000000000000000000499", name: "Rejected", status: "rejected" },
  ];
  invites = [
    { invitedStudentId: userId, status: "pending", expiresAt: new Date(now + 60_000) },
    { invitedStudentId: userId, status: "pending", expiresAt: new Date(now - 60_000) },
  ];
  requests = [
    { studentId: userId, teamId: "66c000000000000000000399", status: "pending", expiresAt: new Date(now + 60_000) },
    { studentId: userId, teamId: "66c000000000000000000398", status: "pending", expiresAt: new Date(now - 60_000) },
    { studentId: memberId, teamId, status: "pending", expiresAt: new Date(now + 60_000) },
    { studentId: memberId, teamId: "66c0000000000000000003", status: "pending", expiresAt: new Date(now - 60_000) },
  ];
  tasks = [
    { _id: "task-overdue", title: "Fix the build", teamId, assigneeId: userId, status: "doing", dueDate: new Date(now - 86_400_000) },
    { _id: "task-upcoming", title: "Write tests", teamId, assigneeId: userId, status: "todo", dueDate: new Date(now + 86_400_000) },
    { _id: "task-no-date", title: "Review UI", teamId, assigneeId: userId, status: "todo", dueDate: null },
    { _id: "task-done", title: "Done task", teamId, assigneeId: userId, status: "done", dueDate: new Date(now - 10_000) },
  ];
  tasks.push(...Array.from({ length: 6 }, (_, index) => ({ _id: `task-extra-${index}`, title: `Extra ${index}`, teamId: teams[1]._id, assigneeId: userId, status: "todo", dueDate: new Date(now + (index + 2) * 86_400_000) })));
  ratings = [{ toStudentId: userId, score: 5 }, { toStudentId: userId, score: 4 }];
  limitCalls = [];
});

test("dashboard requires a logged-in user", async () => {
  assert.equal((await get("/api/dashboard", { auth: false })).status, 401);
});

test("student dashboard counts active work and excludes expired invitations and requests", async () => {
  const response = await get("/api/dashboard");
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.role, "student");
  assert.equal(body.teams.length, 10);
  assert.equal(body.teams[0].status, "open");
  assert.equal(body.teams[0].eventName, "Climate Hackathon");
  assert.equal(body.teams[0].memberCount, 2);
  assert.equal(body.teams[0].openTasks, 3);
  assert.equal(body.teams[0].missingSkillsCount, 1);
  assert.equal(body.invitations.pending, 1);
  assert.equal(body.myRequests.pending, 1);
  assert.equal(body.leaderRequests.pending, 1);
  assert.equal(body.tasks.open, 9);
  assert.equal(body.tasks.overdue, 1);
  assert.equal(body.tasks.next.length, 5);
  assert.equal(body.tasks.next[0].overdue, true);
  assert.deepEqual(body.rating, { average: null, count: 2, visible: false });
  assert.equal(body.nextStep.key, "invitations");
  assert.ok(!("hackathons" in body));
  assert.ok(!JSON.stringify(body).includes("@example.com"));
  assert.ok(!JSON.stringify(body).includes("passwordHash"));
  assert.ok(limitCalls.includes(10));
  assert.ok(limitCalls.includes(5));
});

test("admin dashboard returns status counts and only five newest pending events", async () => {
  const response = await get("/api/dashboard", { sub: adminId });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.role, "admin");
  assert.deepEqual(body.hackathons, { pending: 6, approved: 1, rejected: 1 });
  assert.deepEqual(body.students, { total: 2 });
  assert.deepEqual(body.teams, { total: 12, open: 1, full: 8, closed: 3 });
  assert.equal(body.recentPending.length, 5);
  assert.equal(body.recentPending[0].name, "Pending 1");
  assert.equal(body.nextStep.key, "pending-hackathons");
  assert.ok(!("profile" in body));
  assert.ok(!JSON.stringify(body).includes("@example.com"));
  assert.ok(!JSON.stringify(body).includes("passwordHash"));
  assert.ok(limitCalls.includes(5));
});
