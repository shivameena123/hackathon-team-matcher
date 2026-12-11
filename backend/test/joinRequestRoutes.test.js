import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import Hackathon from "../src/models/Hackathon.js";
import JoinRequest from "../src/models/JoinRequest.js";
import Invitation from "../src/models/Invitation.js";
import Student from "../src/models/Student.js";
import Team from "../src/models/Team.js";
import Task from "../src/models/Task.js";
import joinRequestRoutes from "../src/routes/joinRequestRoutes.js";

process.env.JWT_SECRET = "join-request-route-tests-secret-with-at-least-32-characters";
const leaderId = "64c000000000000000000101";
const applicantId = "64c000000000000000000102";
const memberId = "64c000000000000000000103";
const outsiderId = "64c000000000000000000104";
const eventId = "65c000000000000000000101";
const pastEventId = "65c000000000000000000102";
const teamId = "66c000000000000000000101";
const fullTeamId = "66c000000000000000000102";
const closedTeamId = "66c000000000000000000103";
const ownedEventTeamId = "66c000000000000000000104";
const otherEventTeamId = "66c000000000000000000105";
const students = [
  { _id: leaderId, fullName: "Team Leader", role: "student", availability: "available", skills: ["React"] },
  { _id: applicantId, fullName: "Sam Applicant", role: "student", availability: "available", year: 2, branch: "Computing", skills: ["NodeJS"], interests: [] },
  { _id: memberId, fullName: "Team Member", role: "student", availability: "available", skills: ["React"] },
  { _id: outsiderId, fullName: "Other Student", role: "student", availability: "available", skills: ["Node.js"] },
];
const events = [
  { _id: eventId, name: "Future Hackathon", status: "approved", startDate: new Date(Date.now() + 86400000) },
  { _id: pastEventId, name: "Past Hackathon", status: "approved", startDate: new Date(Date.now() - 86400000) },
];
let teams, requests, originals, url, nextId;
const app = express(); app.use(express.json()); app.use("/api", joinRequestRoutes);
const server = app.listen(0);
const clone = (value) => {
  if (value == null || typeof value !== "object") return value;
  if (value instanceof Date) return new Date(value);
  if (Array.isArray(value)) return value.map(clone);
  return Object.fromEntries(Object.entries(value).filter(([, item]) => typeof item !== "function").map(([key, item]) => [key, clone(item)]));
};
const idOf = (value) => String(value?._id ?? value);
function matches(value, condition) {
  if (condition instanceof RegExp) return condition.test(String(value || ""));
  if (condition && typeof condition === "object" && !(condition instanceof Date) && !Array.isArray(condition)) {
    if ("$in" in condition) return condition.$in.some((item) => idOf(value) === idOf(item));
    if ("$ne" in condition) return idOf(value) !== idOf(condition.$ne);
    if ("$gt" in condition) return new Date(value) > new Date(condition.$gt);
    if ("$gte" in condition) return new Date(value) >= new Date(condition.$gte);
    if ("$lte" in condition) return new Date(value) <= new Date(condition.$lte);
    return true;
  }
  return idOf(value) === idOf(condition);
}
function matchesFilter(record, filter = {}) {
  return Object.entries(filter).every(([key, value]) => {
    if (key === "$or") return value.some((entry) => matchesFilter(record, entry));
    if (key === "expiresAt" && record.expiresAt == null) return false;
    return matches(record[key], value);
  });
}
function query(value) {
  return { select() { return this; }, sort(sortBy = {}) { if (Array.isArray(value)) { const [key, direction] = Object.entries(sortBy)[0] || []; if (key) value = [...value].sort((a, b) => direction * (new Date(a[key] || 0) - new Date(b[key] || 0))); } return this; }, lean() { return Promise.resolve(clone(value)); }, then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); } };
}
function token(id = applicantId) { return jwt.sign({ sub: id }, process.env.JWT_SECRET); }
async function request(path, { id = outsiderId, method = "GET", body, auth = true } = {}) {
  return fetch(`${url}${path}`, { method, headers: { ...(auth ? { authorization: `Bearer ${token(id)}` } : {}), ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
}

before(() => {
  url = `http://127.0.0.1:${server.address().port}`;
  originals = {
    studentFindById: Student.findById, studentFind: Student.find,
    hackathonFind: Hackathon.find, hackathonFindById: Hackathon.findById,
    teamFindById: Team.findById, teamFind: Team.find, teamFindOneAndUpdate: Team.findOneAndUpdate, teamUpdateOne: Team.updateOne,
    invitationUpdateMany: Invitation.updateMany,
    requestFind: JoinRequest.find, requestFindById: JoinRequest.findById, requestExists: JoinRequest.exists, requestCount: JoinRequest.countDocuments,
    taskUpdateMany: Task.updateMany,
    requestCreate: JoinRequest.create, requestUpdateMany: JoinRequest.updateMany, requestUpdateOne: JoinRequest.updateOne, requestFindOneAndUpdate: JoinRequest.findOneAndUpdate,
  };
  Student.findById = (id) => query(students.find((student) => idOf(student) === idOf(id)) || null);
  Student.find = (filter = {}) => query(students.filter((student) => !filter._id || matches(student._id, filter._id)));
  Hackathon.find = (filter = {}) => query(events.filter((event) => matchesFilter(event, filter)));
  Hackathon.findById = (id) => query(events.find((event) => idOf(event._id) === idOf(id)) || null);
  Team.findById = (id) => query(teams.get(idOf(id)) || null);
  Team.find = (filter = {}) => query([...teams.values()].filter((team) => matchesFilter(team, filter)));
  Team.findOneAndUpdate = (filter, update) => {
    const team = teams.get(idOf(filter._id));
    if (team && typeof filter.members === "string" && update.$pull) {
      if (!team.members.some((id) => idOf(id) === idOf(filter.members)) || idOf(team.leaderId) === idOf(filter.members)) return query(null);
      team.members = team.members.filter((id) => idOf(id) !== idOf(filter.members));
      return query(team);
    }
    if (!team || team.status !== filter.status || (filter.members?.$ne && team.members.some((id) => idOf(id) === idOf(filter.members.$ne))) || team.members.length >= team.maxSize) return query(null);
    team.members = [...new Set([...team.members, team.leaderId, ...update.$addToSet.members.$each])];
    return query(team);
  };
  Team.updateOne = async (filter, update) => {
    const team = teams.get(idOf(filter._id));
    if (!team) return { modifiedCount: 0 };
    if (update.$pull) team.members = team.members.filter((id) => idOf(id) !== idOf(update.$pull.members));
    if (update.$set) Object.assign(team, update.$set);
    return { modifiedCount: 1 };
  };
  Invitation.updateMany = async () => ({ modifiedCount: 0 });
  JoinRequest.find = (filter = {}) => query(requests.filter((item) => matchesFilter(item, filter)));
  JoinRequest.findById = (id) => query(requests.find((item) => idOf(item._id) === idOf(id)) || null);
  JoinRequest.exists = async (filter) => requests.some((item) => matchesFilter(item, filter)) ? { _id: "exists" } : null;
  JoinRequest.countDocuments = async (filter) => requests.filter((item) => matchesFilter(item, filter)).length;
  JoinRequest.create = async (data) => { const item = { _id: `77c0000000000000000001${String(++nextId).padStart(2, "0")}`, createdAt: new Date(), status: "pending", ...data }; requests.push(item); return item; };
  JoinRequest.updateMany = async (filter, update) => { let modifiedCount = 0; for (const item of requests) if (matchesFilter(item, filter)) { Object.assign(item, update.$set); modifiedCount += 1; } return { modifiedCount }; };
  JoinRequest.updateOne = async (filter, update) => { const item = requests.find((record) => matchesFilter(record, filter)); if (item) Object.assign(item, update.$set); return { modifiedCount: item ? 1 : 0 }; };
  JoinRequest.findOneAndUpdate = (filter, update) => { const item = requests.find((record) => matchesFilter(record, filter)); if (item) Object.assign(item, update.$set); return query(item || null); };
  Task.updateMany = async () => ({ modifiedCount: 0 });
});

after(() => {
  server.close();
  Object.assign(Student, { findById: originals.studentFindById, find: originals.studentFind });
  Object.assign(Hackathon, { find: originals.hackathonFind, findById: originals.hackathonFindById });
  Object.assign(Team, { findById: originals.teamFindById, find: originals.teamFind, findOneAndUpdate: originals.teamFindOneAndUpdate, updateOne: originals.teamUpdateOne });
  Invitation.updateMany = originals.invitationUpdateMany;
  Object.assign(JoinRequest, { find: originals.requestFind, findById: originals.requestFindById, exists: originals.requestExists, countDocuments: originals.requestCount, create: originals.requestCreate, updateMany: originals.requestUpdateMany, updateOne: originals.requestUpdateOne, findOneAndUpdate: originals.requestFindOneAndUpdate });
  Task.updateMany = originals.taskUpdateMany;
});
beforeEach(() => {
  nextId = 0; requests = [];
  teams = new Map([
    [teamId, { _id: teamId, eventId, leaderId, members: [leaderId, memberId], maxSize: 4, status: "recruiting", lookingForMembers: true, name: "Build Crew", projectDescription: "A campus login app", requiredSkills: ["node js", "MongoDB"], createdAt: new Date() }],
    [fullTeamId, { _id: fullTeamId, eventId, leaderId, members: [leaderId, memberId], maxSize: 2, status: "full", name: "Full Crew" }],
    [closedTeamId, { _id: closedTeamId, eventId, leaderId, members: [leaderId], maxSize: 4, status: "closed", name: "Closed Crew" }],
    [ownedEventTeamId, { _id: ownedEventTeamId, eventId, leaderId: applicantId, members: [applicantId], maxSize: 4, status: "closed", name: "My other crew" }],
    [otherEventTeamId, { _id: otherEventTeamId, eventId: pastEventId, leaderId, members: [leaderId], maxSize: 4, status: "recruiting", name: "Past crew" }],
  ]);
  for (const team of teams.values()) team.save = async () => team;
});

test("open teams requires login and filters full, closed, past, and events the student already joined", async () => {
  assert.equal((await request("/api/teams/open", { auth: false })).status, 401);
  const response = await request("/api/teams/open");
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(data.items.map((item) => item.teamId), [teamId]);
  assert.equal(data.items[0].leaderName, "Team Leader");
  assert.equal(data.items[0].fit.percent, 50);
  assert.deepEqual(data.items[0].missingSkills, ["Node.js", "MongoDB"]);
  assert.deepEqual(data.items[0].fit.matchedSkills, ["Node.js"]);
  assert.equal(data.items[0].requestStatus, "none");
  assert.ok(!JSON.stringify(data).includes("@"));
});

test("open team search normalizes skills, searches descriptions, and paginates", async () => {
  const response = await request("/api/teams/open?skill=NODE.JS&q=login&page=1&limit=1");
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.items.length, 1);
  assert.equal(body.pages, 1);
  assert.equal(body.items[0].teamId, teamId);
  const noMatches = await request("/api/teams/open?skill=Python");
  assert.equal((await noMatches.json()).total, 0);
});

test("open-team filters city, state, mode and attendable events while returning compatibility", async () => {
  const event = events.find((item) => idOf(item._id) === eventId);
  Object.assign(event, { mode: "in-person", city: "Pune", state: "Maharashtra", country: "India" });
  const student = students.find((item) => item._id === outsiderId);
  Object.assign(student, { homeCity: "Chennai", homeState: "Tamil Nadu", country: "India", travelPreference: "local" });
  try {
    const blocked = await (await request(`/api/teams/open?city=pune&state=maharashtra&mode=in-person&attend=true`, { id: outsiderId })).json();
    assert.equal(blocked.items.length, 0);
    const visible = await (await request(`/api/teams/open?city=pune&attend=false`, { id: outsiderId })).json();
    assert.equal(visible.items.length, 1);
    assert.equal(visible.items[0].eventCompatibility.status, "cannot_travel");
    assert.equal(visible.items[0].eventCompatibility.canShareCosts, false);
  } finally {
    for (const field of ["mode", "city", "state", "country"]) delete event[field];
    for (const field of ["homeCity", "homeState", "country", "travelPreference"]) delete student[field];
  }
});

test("problem filter does not let a student browse another team in the same hackathon", async () => {
  const problemA = "65c000000000000000000111";
  const problemB = "65c000000000000000000112";
  const event = events.find((item) => idOf(item._id) === eventId);
  event.problemStatements = [{ _id: problemA, title: "Accessible travel" }, { _id: problemB, title: "Green campus" }];
  const current = teams.get(teamId);
  current.problemStatementId = problemA;
  current.members.push(applicantId);
  teams.set("66c000000000000000000199", { _id: "66c000000000000000000199", eventId, problemStatementId: problemB, leaderId, members: [leaderId], maxSize: 4, status: "recruiting", name: "Green Crew", requiredSkills: ["React"], createdAt: new Date() });
  try {
    const response = await request(`/api/teams/open?eventId=${eventId}&problemStatementId=${problemB}`, { id: applicantId });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(body.items.map((item) => item.name), []);
    assert.equal(body.meta.reason, "alreadyInTeam");
    assert.deepEqual(body.problemCounts.map((item) => item.openTeamsCount), [1, 1]);
    assert.equal(body.total, 0);
  } finally { delete event.problemStatements; }
});

test("empty open-team reason is alreadyInTeam for a student who joined the selected event", async () => {
  const response = await request(`/api/teams/open?eventId=${eventId}`, { id: applicantId });
  const body = await response.json();
  assert.equal(body.items.length, 0);
  assert.equal(body.meta.reason, "alreadyInTeam");
  assert.ok(!JSON.stringify(body).includes("@example.com"));
});

test("empty open-team reason is noTeams when the selected event has no teams", async () => {
  teams.clear();
  const response = await request(`/api/teams/open?eventId=${eventId}`);
  const body = await response.json();
  assert.equal(body.items.length, 0);
  assert.equal(body.meta.reason, "noTeams");
});

test("empty open-team reason is allFull when the event teams are full or closed", async () => {
  teams.delete(teamId);
  const response = await request(`/api/teams/open?eventId=${eventId}`);
  const body = await response.json();
  assert.equal(body.items.length, 0);
  assert.equal(body.meta.reason, "allFull");
});

test("empty open-team reason is filtered when search filters hide available teams", async () => {
  const response = await request(`/api/teams/open?eventId=${eventId}&skill=Python`);
  const body = await response.json();
  assert.equal(body.items.length, 0);
  assert.equal(body.meta.reason, "filtered");
});

test("empty open-team reason is profileBusy when the student's profile is Busy", async () => {
  const student = students.find((item) => item._id === outsiderId);
  student.availability = "busy";
  try {
    const response = await request(`/api/teams/open?eventId=${eventId}&skill=Python`);
    const body = await response.json();
    assert.equal(body.items.length, 0);
    assert.equal(body.meta.reason, "profileBusy");
  } finally { student.availability = "available"; }
});

test("students can send one clean join request, while duplicates and overlong messages are rejected", async () => {
  const success = await request(`/api/teams/${teamId}/join-requests`, { method: "POST", body: { message: "  <b>Hello team</b>  " } });
  const body = await success.json();
  assert.equal(success.status, 201);
  assert.equal(body.request.message, "Hello team");
  assert.ok(requests[0].expiresAt > new Date());
  assert.equal((await request(`/api/teams/${teamId}/join-requests`, { method: "POST", body: {} })).status, 409);
  assert.equal((await request(`/api/teams/${closedTeamId}/join-requests`, { method: "POST", body: {} })).status, 400);
  assert.equal((await request(`/api/teams/${teamId}/join-requests`, { method: "POST", body: { message: "x".repeat(301) } })).status, 400);
});

test("join requests reject unavailable, admin, already-joined, and over-limit students", async () => {
  const applicant = students.find((student) => student._id === outsiderId);
  applicant.availability = "busy";
  assert.equal((await request(`/api/teams/${teamId}/join-requests`, { method: "POST", body: {} })).status, 400);
  applicant.availability = "available"; applicant.role = "admin";
  assert.equal((await request(`/api/teams/${teamId}/join-requests`, { method: "POST", body: {} })).status, 400);
  applicant.role = "student";
  assert.equal((await request(`/api/teams/${teamId}/join-requests`, { id: applicantId, method: "POST", body: {} })).status, 400);
  for (let index = 0; index < 5; index += 1) requests.push({ _id: `77c00000000000000000018${index}`, teamId: `66c0000000000000000002${index}`, eventId, studentId: outsiderId, status: "pending", expiresAt: new Date(Date.now() + 86400000) });
  assert.equal((await request(`/api/teams/${teamId}/join-requests`, { method: "POST", body: {} })).status, 400);
});

test("team leaders can see requests but other students cannot, and student requests expire on read", async () => {
  const pending = { _id: "77c000000000000000000199", teamId, eventId, studentId: outsiderId, status: "pending", message: "Hello", createdAt: new Date(), expiresAt: new Date(Date.now() - 1000) };
  requests.push(pending);
  assert.equal((await request(`/api/teams/${teamId}/join-requests`, { id: outsiderId })).status, 403);
  const listed = await request(`/api/teams/${teamId}/join-requests`, { id: leaderId });
  assert.equal(listed.status, 200);
  const listBody = await listed.json();
  assert.equal(listBody.items[0].student.fullName, "Other Student");
  assert.ok(!JSON.stringify(listBody).includes("@"));
  const mine = await request("/api/join-requests/mine");
  assert.equal(mine.status, 200);
  assert.equal((await mine.json()).items[0].status, "expired");
  assert.equal(pending.status, "expired");
});

test("leader accepts eligible request through shared join logic; leader cannot leave", async () => {
  const pending = { _id: "77c000000000000000000198", teamId, eventId, studentId: outsiderId, status: "pending", createdAt: new Date(), expiresAt: new Date(Date.now() + 86400000) };
  requests.push(pending);
  const denied = await request(`/api/join-requests/${pending._id}/accept`, { id: outsiderId, method: "POST", body: {} });
  assert.equal(denied.status, 403);
  const accepted = await request(`/api/join-requests/${pending._id}/accept`, { id: leaderId, method: "POST", body: {} });
  assert.equal(accepted.status, 200);
  assert.equal(pending.status, "accepted");
  assert.ok(teams.get(teamId).members.includes(outsiderId));
  assert.equal((await request(`/api/teams/${teamId}/leave`, { id: leaderId, method: "POST", body: {} })).status, 400);
});

test("join requests cannot be accepted after expiry, when full, or after the student joins another team", async () => {
  const expired = { _id: "77c000000000000000000181", teamId, eventId, studentId: outsiderId, status: "pending", expiresAt: new Date(Date.now() - 1000) };
  requests.push(expired);
  const expiredResponse = await request(`/api/join-requests/${expired._id}/accept`, { id: leaderId, method: "POST", body: {} });
  assert.equal(expiredResponse.status, 400); assert.equal(expired.status, "expired");
  const fullRequest = { _id: "77c000000000000000000182", teamId: fullTeamId, eventId, studentId: outsiderId, status: "pending", expiresAt: new Date(Date.now() + 86400000) };
  requests.push(fullRequest);
  assert.equal((await request(`/api/join-requests/${fullRequest._id}/accept`, { id: leaderId, method: "POST", body: {} })).status, 400);
  const noLongerEligible = { _id: "77c000000000000000000183", teamId, eventId, studentId: applicantId, status: "pending", expiresAt: new Date(Date.now() + 86400000) };
  requests.push(noLongerEligible);
  assert.equal((await request(`/api/join-requests/${noLongerEligible._id}/accept`, { id: leaderId, method: "POST", body: {} })).status, 400);
});

test("leaders can decline requests and students can cancel their own", async () => {
  const declined = { _id: "77c000000000000000000184", teamId, eventId, studentId: outsiderId, status: "pending", expiresAt: new Date(Date.now() + 86400000) };
  const cancelled = { _id: "77c000000000000000000185", teamId, eventId, studentId: outsiderId, status: "pending", expiresAt: new Date(Date.now() + 86400000) };
  requests.push(declined, cancelled);
  assert.equal((await request(`/api/join-requests/${declined._id}/decline`, { id: outsiderId, method: "POST", body: {} })).status, 403);
  assert.equal((await request(`/api/join-requests/${declined._id}/decline`, { id: leaderId, method: "POST", body: {} })).status, 200);
  assert.equal(declined.status, "declined");
  assert.equal((await request(`/api/join-requests/${cancelled._id}/cancel`, { id: outsiderId, method: "POST", body: {} })).status, 200);
  assert.equal(cancelled.status, "cancelled");
});

test("received count includes pending requests for every team led by the current student", async () => {
  requests.push(
    { _id: "77c000000000000000000191", teamId, eventId, studentId: outsiderId, status: "pending", expiresAt: new Date(Date.now() + 86400000) },
    { _id: "77c000000000000000000192", teamId: fullTeamId, eventId, studentId: applicantId, status: "pending", expiresAt: new Date(Date.now() + 86400000) },
    { _id: "77c000000000000000000193", teamId, eventId, studentId: memberId, status: "pending", expiresAt: new Date(Date.now() - 1000) },
  );
  const response = await request("/api/join-requests/received/count", { id: leaderId });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).pending, 2);
});

test("a member can leave and a leader can remove a member; a full team reopens", async () => {
  const response = await request(`/api/teams/${fullTeamId}/leave`, { id: memberId, method: "POST", body: {} });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.status, "recruiting");
  assert.equal(teams.get(fullTeamId).lookingForMembers, true);
  teams.get(fullTeamId).members.push(memberId); teams.get(fullTeamId).status = "full"; teams.get(fullTeamId).lookingForMembers = false;
  const removed = await request(`/api/teams/${fullTeamId}/members/${memberId}/remove`, { id: leaderId, method: "POST", body: {} });
  assert.equal(removed.status, 200);
  assert.equal((await removed.json()).status, "recruiting");
  assert.equal((await request(`/api/teams/${fullTeamId}/members/${leaderId}/remove`, { id: leaderId, method: "POST", body: {} })).status, 400);
});

test("leaders close teams and cancel pending requests; reopen requires a free place", async () => {
  const pending = { _id: "77c000000000000000000190", teamId, eventId, studentId: outsiderId, status: "pending", expiresAt: new Date(Date.now() + 86400000) };
  requests.push(pending);
  const closed = await request(`/api/teams/${teamId}/close`, { id: leaderId, method: "POST", body: {} });
  assert.equal(closed.status, 200);
  assert.equal(teams.get(teamId).status, "closed");
  assert.equal(pending.status, "cancelled");
  assert.equal((await request(`/api/teams/${fullTeamId}/reopen`, { id: leaderId, method: "POST", body: {} })).status, 400);
  assert.equal((await request(`/api/teams/${teamId}/reopen`, { id: leaderId, method: "POST", body: {} })).status, 200);
  assert.equal(teams.get(teamId).status, "recruiting");
});
