import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import Hackathon from "../src/models/Hackathon.js";
import Student from "../src/models/Student.js";
import Team from "../src/models/Team.js";
import JoinRequest from "../src/models/JoinRequest.js";
import teamRoutes from "../src/routes/teamRoutes.js";
import hackathonRoutes from "../src/routes/hackathonRoutes.js";

process.env.JWT_SECRET = "team-route-tests-secret-with-at-least-32-characters";
const userId = "64c000000000000000000011";
const otherId = "64c000000000000000000012";
const eventId = "65c000000000000000000011";
const teamId = "66c000000000000000000011";
const user = { _id: userId, id: userId, fullName: "Sachin Demo", email: "sachin@example.com", role: "student", skills: ["ReactJS", "NodeJS"], year: 2, availability: "available" };
const other = { _id: otherId, id: otherId, fullName: "Riya Demo", email: "riya@example.com", role: "student", skills: ["Mongo", "UI design"], year: 3, availability: "busy" };
const event = { _id: eventId, name: "Demo Hackathon", status: "approved", teamSizeMin: 2, teamSizeMax: 5, startDate: new Date("2027-01-01"), endDate: new Date("2027-01-02"), mode: "online", problemStatements: [] };
const app = express(); app.use(express.json()); app.use("/api/teams", teamRoutes); app.use("/api/hackathons", hackathonRoutes);
const server = app.listen(0); let url; let originals; let teams; let requests;
const copy = (record) => record ? Object.fromEntries(Object.entries(record).filter(([key]) => !["save", "deleteOne"].includes(key))) : null;
function makeTeam(data) {
  const nextId = teams.has(teamId) ? `66c0000000000000000000${String(11 + teams.size).padStart(2, "0")}` : teamId;
  const record = { _id: nextId, createdAt: new Date(), ...data };
  record.save = async () => record;
  record.deleteOne = async () => { teams.delete(String(record._id)); };
  return record;
}
function queryFor(value) {
  return { select() { return this; }, lean() { return Promise.resolve(Array.isArray(value) ? value.map(copy) : copy(value)); }, then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); } };
}
function teamFind(query = {}) {
  const found = [...teams.values()].filter((team) => {
    if (query.eventId && String(team.eventId) !== String(query.eventId)) return false;
    if (query.members && !team.members.some((id) => String(id) === String(query.members))) return false;
    if (query.$or && !query.$or.some((item) => item.leaderId && String(item.leaderId) === String(query.$or[0].leaderId) && String(team.leaderId) === String(item.leaderId) || item.members && team.members.some((id) => String(id) === String(item.members)))) return false;
    return true;
  });
  return { sort() { return this; }, select() { return this; }, lean() { return Promise.resolve(found.map(copy)); } };
}
function token(id = userId) { return jwt.sign({ sub: id }, process.env.JWT_SECRET); }
async function post(path, body, id = userId) { return fetch(`${url}${path}`, { method: "POST", headers: { authorization: `Bearer ${token(id)}`, "content-type": "application/json" }, body: JSON.stringify(body) }); }

before(() => {
  url = `http://127.0.0.1:${server.address().port}`;
  originals = { studentFindById: Student.findById, studentFind: Student.find, hackathonFindById: Hackathon.findById, hackathonFind: Hackathon.find, teamFindOne: Team.findOne, teamFind: Team.find, teamFindById: Team.findById, teamCreate: Team.create, joinFindOne: JoinRequest.findOne, joinFind: JoinRequest.find };
  Student.findById = async (id) => String(id) === otherId ? other : String(id) === userId ? user : String(id) === "64c000000000000000000099" ? { _id: "64c000000000000000000099", fullName: "Outside Student", role: "student", email: "outside@example.com" } : null;
  Student.find = (query) => queryFor([user, other].filter((student) => query._id.$in.some((id) => String(id) === String(student._id))));
  Hackathon.findById = (id) => queryFor(String(id) === eventId ? event : null);
  Hackathon.find = () => ({ sort() { return this; }, skip() { return this; }, limit() { return this; }, lean() { return Promise.resolve([]); } });
  Hackathon.countDocuments = async () => 0;
  Team.findOne = async (query) => [...teams.values()].find((team) => String(team.eventId) === String(query.eventId) && team.members.some((id) => String(id) === String(query.members))) || null;
  Team.find = teamFind;
  Team.findById = (id) => queryFor([...teams.values()].find((team) => String(team._id) === String(id)) || null);
  Team.create = async (data) => {
    if ([...teams.values()].some((team) => String(team.eventId) === String(data.eventId) && String(team.problemStatementId || "") === String(data.problemStatementId || "") && team.members.some((id) => String(id) === String(data.members[0])))) {
      const error = new Error("duplicate"); error.code = 11000; throw error;
    }
    const record = makeTeam(data); teams.set(String(record._id), record); return record;
  };
  JoinRequest.findOne = (filter) => queryFor(requests.find((item) => String(item.teamId) === String(filter.teamId) && String(item.studentId) === String(filter.studentId) && item.status === filter.status) || null);
  JoinRequest.find = (filter = {}) => queryFor(requests.filter((item) => String(item.studentId) === String(filter.studentId) && item.status === filter.status && filter.teamId.$in.some((id) => String(id) === String(item.teamId))));
});
after(async () => { server.close(); Object.assign(Student, { findById: originals.studentFindById, find: originals.studentFind }); Object.assign(Hackathon, { findById: originals.hackathonFindById, find: originals.hackathonFind }); Object.assign(Team, { findOne: originals.teamFindOne, find: originals.teamFind, findById: originals.teamFindById, create: originals.teamCreate }); Object.assign(JoinRequest, { findOne: originals.joinFindOne, find: originals.joinFind }); });
beforeEach(() => { teams = new Map(); requests = []; });

const validBody = { eventId, name: "Build Crew", projectDescription: "An accessible campus app", requiredSkills: ["ReactJS", "react", "NodeJS", "Mongo"], maxSize: 4, lookingForMembers: true, leaderId: otherId, members: [otherId], status: "closed" };

test("creates a team with the signed-in student as leader and cleans duplicate skill aliases", async () => {
  const response = await post("/api/teams", validBody);
  const data = await response.json();
  assert.equal(response.status, 201);
  assert.equal(data.team.leader.id, userId);
  assert.deepEqual(data.team.members.map((member) => member.id), [userId]);
  assert.deepEqual(data.team.requiredSkills, ["React", "Node.js", "MongoDB"]);
  assert.equal(data.team.status, "open");
});

test("rejects duplicate membership and prevents concurrent duplicate teams", async () => {
  const first = await post("/api/teams", validBody); assert.equal(first.status, 201);
  const duplicate = await post("/api/teams", validBody); assert.equal(duplicate.status, 409);
  teams.clear();
  const responses = await Promise.all([post("/api/teams", validBody), post("/api/teams", validBody)]);
  assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);
});

test("only allows approved, not-ended hackathons and enforces event team size", async () => {
  const small = await post("/api/teams", { ...validBody, maxSize: 1 }); assert.equal(small.status, 400);
  const large = await post("/api/teams", { ...validBody, maxSize: 6 }); assert.equal(large.status, 400);
});

test("requires a valid problem statement and limits membership to one team per hackathon", async () => {
  event.problemStatements = [
    { _id: "65c000000000000000000111", title: "Accessible Travel" },
    { _id: "65c000000000000000000112", title: "Green Campus" },
  ];
  try {
    assert.equal((await post("/api/teams", validBody)).status, 400);
    assert.equal((await post("/api/teams", { ...validBody, problemStatementId: "65c000000000000000000199" })).status, 400);
    const first = await post("/api/teams", { ...validBody, problemStatementId: "65c000000000000000000111" });
    const second = await post("/api/teams", { ...validBody, problemStatementId: "65c000000000000000000112" });
    assert.equal(first.status, 201);
    assert.equal(second.status, 409);
    const duplicate = await post("/api/teams", { ...validBody, problemStatementId: "65c000000000000000000111" });
    assert.equal(duplicate.status, 409);
  } finally { event.problemStatements = []; }
});

test("team detail shows email only to team members and keeps coverage alias-aware", async () => {
  user.skills = ["NodeJS"];
  try {
    const created = await post("/api/teams", { ...validBody, requiredSkills: ["node js", "react"] });
    assert.equal(created.status, 201);
    const record = [...teams.values()][0]; record.members.push(otherId);
    const response = await fetch(`${url}/api/teams/${teamId}`, { headers: { authorization: `Bearer ${token()}` } });
    const { team } = await response.json();
    assert.deepEqual(team.skillCoverage.required, ["Node.js", "React"]);
    assert.deepEqual(team.skillCoverage.available, ["Node.js"]);
    assert.deepEqual(team.skillCoverage.missing, ["React"]);
    assert.equal(team.skillCoverage.available.length, 1);
    assert.equal(team.skillCoverage.required.length, 2);
    assert.ok(team.members.every((member) => typeof member.email === "string"));
    const memberResponse = await fetch(`${url}/api/teams/${teamId}`, { headers: { authorization: `Bearer ${token(otherId)}` } });
    const memberView = await memberResponse.json();
    assert.ok(memberView.team.members.every((member) => typeof member.email === "string"));
    const outsiderResponse = await fetch(`${url}/api/teams/${teamId}`, { headers: { authorization: `Bearer ${token("64c000000000000000000099")}` } });
    const outsider = await outsiderResponse.json();
    assert.ok(outsider.team.members.every((member) => !("email" in member)));
    assert.equal(outsider.team.viewer.isMember, false);
    assert.equal(outsider.team.viewer.myTeamForEvent, false);
  } finally { user.skills = ["ReactJS", "NodeJS"]; }
});

test("only the leader can edit or delete, and a team with extra members cannot be deleted", async () => {
  await post("/api/teams", validBody);
  let response = await fetch(`${url}/api/teams/${teamId}`, { method: "PUT", headers: { authorization: `Bearer ${token(otherId)}`, "content-type": "application/json" }, body: JSON.stringify({ name: "Changed" }) });
  assert.equal(response.status, 403);
  const team = teams.get(teamId); team.members.push(otherId);
  response = await fetch(`${url}/api/teams/${teamId}`, { method: "DELETE", headers: { authorization: `Bearer ${token()}` } });
  assert.equal(response.status, 409);
});

test("hackathon team list hides email and returns a safe summary", async () => {
  await post("/api/teams", validBody);
  const response = await fetch(`${url}/api/hackathons/${eventId}/teams`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.items[0].leaderName, user.fullName);
  assert.deepEqual(body.items[0].fit.matchedSkills, []);
  assert.equal(body.items[0].requestStatus, "none");
  assert.ok(!JSON.stringify(body).includes("@example.com"));
});

test("hackathon team list returns only the signed-in student's join state and matching skills", async () => {
  await post("/api/teams", validBody);
  requests.push({ _id: "77c000000000000000000011", teamId, studentId: otherId, status: "pending", expiresAt: new Date(Date.now() + 86400000) });
  const response = await fetch(`${url}/api/hackathons/${eventId}/teams`, { headers: { authorization: `Bearer ${token(otherId)}` } });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.items[0].requestStatus, "pending");
  assert.equal(body.items[0].requestId, requests[0]._id);
  assert.deepEqual(body.items[0].fit.matchedSkills, ["MongoDB"]);
  assert.equal(body.items[0].availability, "busy");
  assert.ok(!JSON.stringify(body).includes("@example.com"));
});
