import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import Hackathon from "../src/models/Hackathon.js";
import Student from "../src/models/Student.js";
import Team from "../src/models/Team.js";
import Rating from "../src/models/Rating.js";
import teamRoutes from "../src/routes/teamRoutes.js";

process.env.JWT_SECRET = "matching-route-tests-secret-at-least-32-characters";
const leaderId = "64c000000000000000000101";
const memberId = "64c000000000000000000102";
const busyId = "64c000000000000000000103";
const eventMemberId = "64c000000000000000000104";
const adminId = "64c000000000000000000105";
const eligibleId = "64c000000000000000000106";
const otherEventId = "64c000000000000000000107";
const eventId = "65c000000000000000000101";
const teamId = "66c000000000000000000101";
const otherTeamId = "66c000000000000000000102";

const students = [
  { _id: leaderId, fullName: "Team Leader", role: "student", availability: "available", skills: [], email: "leader@example.com", passwordHash: "private" },
  { _id: memberId, fullName: "Team Member", role: "student", availability: "available", skills: ["NodeJS"], email: "member@example.com" },
  { _id: busyId, fullName: "Busy Student", role: "student", availability: "busy", skills: ["MongoDB"] },
  { _id: eventMemberId, fullName: "Already Teamed", role: "student", availability: "available", skills: ["MongoDB"] },
  { _id: adminId, fullName: "Administrator", role: "admin", availability: "available", skills: ["MongoDB"] },
  { _id: eligibleId, fullName: "Ava Eligible", year: 2, branch: "Computer Science", role: "student", availability: "available", skills: ["mongo", "React"], interests: ["AI", "Design"], projects: [{ title: "Campus Data Hub", technologies: ["MongoDB", "NodeJS"], contribution: "Built data storage", url: "https://github.com/example/project", demoLink: "https://example.com/demo" }], email: "private@example.com", passwordHash: "secret" },
  { _id: otherEventId, fullName: "Other Event Teammate", year: 3, branch: "IT", role: "student", availability: "available", skills: ["MongoDB"], interests: [], projects: [] },
];

let activeTeam;
let matchingTeams;
let teamWrites;
let queryLog;
let url;
let originalMethods;
const app = express(); app.use(express.json()); app.use("/api/teams", teamRoutes);
const server = app.listen(0);
const clone = (value) => value ? structuredClone(value) : null;
function chain(value) { return { select() { return this; }, lean() { return Promise.resolve(clone(value)); } }; }
function createToken(id = leaderId) { return jwt.sign({ sub: id }, process.env.JWT_SECRET); }

async function get(path, { id, auth = true } = {}) {
  return fetch(`${url}${path}`, { headers: auth ? { authorization: `Bearer ${createToken(id)}` } : {} });
}

before(() => {
  url = `http://127.0.0.1:${server.address().port}`;
  originalMethods = {
    studentFindById: Student.findById, studentFind: Student.find, studentFindOne: Student.findOne,
    teamFindById: Team.findById, teamFind: Team.find, teamCreate: Team.create,
    hackathonFindById: Hackathon.findById,
    ratingAggregate: Rating.aggregate,
  };
  Student.findById = async (id) => students.find((student) => String(student._id) === String(id)) || null;
  Student.find = (query) => {
    queryLog.student.push(query);
    if (query._id?.$in) return chain(students.filter((student) => query._id.$in.some((id) => String(id) === String(student._id))).map(({ _id, skills }) => ({ _id, skills })));
    const excluded = new Set((query._id?.$nin || []).map(String));
    return chain(students.filter((student) => !excluded.has(String(student._id)) && student.availability === query.availability && query.role.$ne !== student.role));
  };
  Student.findOne = (query) => {
    queryLog.student.push(query);
    const idFilter = query.$and?.find((clause) => typeof clause._id === "string")?._id;
    const excluded = new Set(query.$and?.find((clause) => clause._id?.$nin)?._id.$nin.map(String) || []);
    const student = students.find((candidate) => String(candidate._id) === String(idFilter)
      && !excluded.has(String(candidate._id))
      && candidate.availability === query.availability
      && candidate.role !== query.role.$ne) || null;
    return chain(student);
  };
  Team.findById = (id) => chain(String(id) === String(teamId) ? activeTeam : null);
  Team.find = (query) => {
    queryLog.team.push(query);
    return { select() { return this; }, lean() { return Promise.resolve(clone(matchingTeams)); } };
  };
  Team.create = async () => { teamWrites += 1; throw new Error("matching must not create teams"); };
  Hackathon.findById = (id) => chain(String(id) === String(eventId) ? { _id: eventId, name: "Campus Hackathon", themes: ["AI", "Accessibility"] } : null);
  Rating.aggregate = async () => [];
});

after(() => {
  server.close();
  Object.assign(Student, { findById: originalMethods.studentFindById, find: originalMethods.studentFind, findOne: originalMethods.studentFindOne });
  Object.assign(Team, { findById: originalMethods.teamFindById, find: originalMethods.teamFind, create: originalMethods.teamCreate });
  Hackathon.findById = originalMethods.hackathonFindById;
  Rating.aggregate = originalMethods.ratingAggregate;
});

beforeEach(() => {
  queryLog = { student: [], team: [] };
  teamWrites = 0;
  activeTeam = { _id: teamId, eventId, leaderId, members: [leaderId, memberId], maxSize: 5, status: "recruiting", requiredSkills: ["node js", "MongoDB"], projectDescription: "A campus project" };
  matchingTeams = [
    { _id: teamId, leaderId, members: [leaderId, memberId] },
    { _id: otherTeamId, leaderId: eventMemberId, members: [eventMemberId], status: "closed" },
  ];
});

test("requires login, verifies the team leader, and returns 404 for a missing team", async () => {
  assert.equal((await get(`/api/teams/${teamId}/matches`, { auth: false })).status, 401);
  const outsiderResponse = await get(`/api/teams/${teamId}/matches`, { id: otherEventId });
  assert.equal(outsiderResponse.status, 403);
  const missingResponse = await get("/api/teams/66c000000000000000000199/matches");
  assert.equal(missingResponse.status, 404);
});

test("rejects full and closed teams", async () => {
  activeTeam.maxSize = 2;
  let response = await get(`/api/teams/${teamId}/matches`);
  assert.equal(response.status, 400);
  assert.equal((await response.json()).message, "This team is full or closed.");
  activeTeam.maxSize = 5; activeTeam.status = "closed";
  response = await get(`/api/teams/${teamId}/matches`);
  assert.equal(response.status, 400);
});

test("returns ranked public candidates and excludes busy, admin and same-event members", async () => {
  const response = await get(`/api/teams/${teamId}/matches`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.teamId, teamId);
  assert.deepEqual(body.missingSkills, ["MongoDB"]);
  assert.deepEqual(body.candidates.map(({ fullName }) => fullName), ["Ava Eligible", "Other Event Teammate"]);
  assert.deepEqual(queryLog.team[0], { eventId });
  assert.equal(queryLog.student.length, 2);
  const candidatesQuery = queryLog.student.find((query) => query._id?.$nin);
  assert.ok(candidatesQuery._id.$nin.includes(leaderId));
  assert.ok(candidatesQuery._id.$nin.includes(memberId));
  assert.ok(candidatesQuery._id.$nin.includes(eventMemberId));
  assert.equal(candidatesQuery.availability, "available");
  assert.equal(candidatesQuery.role.$ne, "admin");
  assert.ok(body.candidates.every((candidate) => !("email" in candidate) && !("passwordHash" in candidate) && !("projects" in candidate)));
  const publicFields = ["branch", "breakdown", "fullName", "matchedSkills", "reason", "score", "studentId", "year"];
  assert.deepEqual(body.candidates.map((candidate) => Object.keys(candidate).sort()), Array.from({ length: body.candidates.length }, () => publicFields));
  assert.equal(teamWrites, 0);
});

test("uses the leader even if the leader is missing from the members array", async () => {
  activeTeam.members = [memberId];
  const response = await get(`/api/teams/${teamId}/matches`);
  assert.equal(response.status, 200);
  assert.ok(queryLog.student.find((query) => query._id?.$nin)._id.$nin.includes(leaderId));
  assert.ok(queryLog.student.find((query) => query._id?.$in)._id.$in.includes(leaderId));
});

test("returns the no-requirements message and performs no scoring queries", async () => {
  activeTeam.requiredSkills = [];
  const response = await get(`/api/teams/${teamId}/matches`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body, { teamId, missingSkills: [], candidates: [], message: "Add required skills to your team to get matches." });
  assert.deepEqual(queryLog.student, []);
  assert.deepEqual(queryLog.team, []);
});

test("matching endpoint performs no database writes", async () => {
  await get(`/api/teams/${teamId}/matches`);
  assert.equal(teamWrites, 0);
});

test("candidate preview enforces authentication, leader access, team status and eligibility", async () => {
  assert.equal((await get(`/api/teams/${teamId}/candidates/${eligibleId}`, { auth: false })).status, 401);
  assert.equal((await get(`/api/teams/${teamId}/candidates/${eligibleId}`, { id: otherEventId })).status, 403);
  assert.equal((await get(`/api/teams/66c000000000000000000199/candidates/${eligibleId}`)).status, 404);
  assert.equal((await get(`/api/teams/${teamId}/candidates/64c000000000000000000199`)).status, 404);
  activeTeam.maxSize = 2;
  let response = await get(`/api/teams/${teamId}/candidates/${eligibleId}`);
  assert.equal(response.status, 400);
  activeTeam.maxSize = 5; activeTeam.status = "closed";
  response = await get(`/api/teams/${teamId}/candidates/${eligibleId}`);
  assert.equal(response.status, 400);
  activeTeam.status = "recruiting";
  for (const ineligibleId of [memberId, busyId, eventMemberId, adminId]) {
    response = await get(`/api/teams/${teamId}/candidates/${ineligibleId}`);
    assert.equal(response.status, 404);
  }
});

test("candidate preview returns only allowed profile data and performs no writes", async () => {
  const response = await get(`/api/teams/${teamId}/candidates/${eligibleId}`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body.student, {
    studentId: eligibleId,
    fullName: "Ava Eligible",
    year: 2,
    branch: "Computer Science",
    availability: "available",
    skills: ["MongoDB", "React"],
    interests: ["AI", "Design"],
    projects: [{
      title: "Campus Data Hub",
      technologies: ["MongoDB", "Node.js"],
      contribution: "Built data storage",
      url: "https://github.com/example/project",
      demoLink: "https://example.com/demo",
    }],
    ratingSummary: { average: null, count: 0, visible: false },
  });
  assert.ok(!JSON.stringify(body).includes("@example.com"));
  assert.ok(!JSON.stringify(body).includes("passwordHash"));
  assert.equal(teamWrites, 0);
});
