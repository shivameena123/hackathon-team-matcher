import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import Student from "../src/models/Student.js";
import Team from "../src/models/Team.js";
import Rating from "../src/models/Rating.js";
import profileRoutes from "../src/routes/profileRoutes.js";

process.env.JWT_SECRET = "profile-test-secret-that-is-long-enough";
const ownId = "64b000000000000000000001";
const otherId = "64b000000000000000000002";
const app = express();
app.use(express.json());
app.use("/api", profileRoutes);
const server = app.listen(0);
let url;
let originals;
let students;
let teamExists;
let ratingAggregate;

function makeStudent(id, extra = {}) {
  return {
    _id: id,
    fullName: id === ownId ? "Profile Tester" : "Demo Teammate",
    email: id === ownId ? "private@example.com" : "hidden@example.com",
    passwordHash: "must-never-be-returned",
    role: "student",
    isDemo: id === otherId,
    year: 2,
    branch: "Computer Science",
    bio: "Builds student projects.",
    skills: [], interests: [], preferredRoles: [], availability: "available", projects: [],
    async save() { return this; },
    ...extra,
  };
}

before(() => {
  url = `http://127.0.0.1:${server.address().port}`;
  originals = Student.findById;
  teamExists = Team.exists;
  ratingAggregate = Rating.aggregate;
  Student.findById = async (id) => students.get(String(id)) || null;
  Team.exists = async () => false;
  Rating.aggregate = async () => [];
});

beforeEach(() => {
  students = new Map([[ownId, makeStudent(ownId)], [otherId, makeStudent(otherId)]]);
});

after(() => { Student.findById = originals; Team.exists = teamExists; Rating.aggregate = ratingAggregate; server.close(); });

const token = jwt.sign({ sub: ownId }, process.env.JWT_SECRET, { expiresIn: "7d" });
async function call(path, { method = "GET", body, auth = true } = {}) {
  return fetch(`${url}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(auth ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

test("gets the signed-in student's own profile without a password hash", async () => {
  const response = await call("/api/profile");
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.profile.name, "Profile Tester");
  assert.equal(data.profile.email, "private@example.com");
  assert.equal(data.profile.availability, "available");
  assert.equal(JSON.stringify(data).includes("passwordHash"), false);
});

test("rejects profile requests without authentication", async () => {
  assert.equal((await call("/api/profile", { auth: false })).status, 401);
});

test("updates only profile fields and ignores email, role, isDemo and id", async () => {
  const response = await call("/api/profile", {
    method: "PUT",
    body: { name: "  Updated Name  ", branch: "Software Engineering", availability: "busy", email: "attacker@example.com", role: "admin", isDemo: true, _id: otherId },
  });
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.profile.name, "Updated Name");
  assert.equal(data.profile.email, "private@example.com");
  assert.equal(data.profile.availability, "busy");
  assert.equal(students.get(ownId).role, "student");
  assert.equal(students.get(ownId).isDemo, false);
  assert.equal(String(students.get(ownId)._id), ownId);
});

test("cleans skill aliases and keeps the first display label", async () => {
  const response = await call("/api/profile", { method: "PUT", body: { name: "Profile Tester", skills: [" NodeJS ", "node", "Node.js", "ReactJS", "react"] } });
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(data.profile.skills, ["Node.js", "React"]);
});

test("rejects invalid project links with a field-level error", async () => {
  const response = await call("/api/profile", { method: "PUT", body: { name: "Profile Tester", projects: [{ title: "Demo app", githubLink: "abc" }] } });
  const data = await response.json();
  assert.equal(response.status, 400);
  assert.equal(data.field, "projects.0.githubLink");
  assert.match(data.message, /http or https/i);
});

test("rejects more than 30 skills", async () => {
  const response = await call("/api/profile", { method: "PUT", body: { name: "Profile Tester", skills: Array.from({ length: 31 }, (_, index) => `Skill ${index}`) } });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).field, "skills");
});

test("public student profiles do not expose email, password hash, role or demo flag", async () => {
  const response = await call(`/api/users/${otherId}`);
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.profile.name, "Demo Teammate");
  for (const secret of ["email", "passwordHash", "role", "isDemo"]) assert.equal(JSON.stringify(data).includes(secret), false);
});

test("returns 404 for an invalid or unknown public profile id", async () => {
  assert.equal((await call("/api/users/not-an-object-id")).status, 404);
  assert.equal((await call("/api/users/64b000000000000000000099")).status, 404);
});

test("accepts valid projects and maps model fields to profile labels", async () => {
  const response = await call("/api/profile", {
    method: "PUT",
    body: { name: "Profile Tester", projects: [{ title: "Team app", description: "A sample.", technologies: ["NodeJS", "node"], myContribution: "Built the API", githubLink: "https://github.com/example/app", demoLink: "https://example.com/demo" }] },
  });
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(data.profile.projects[0].technologies, ["Node.js"]);
  assert.equal(data.profile.projects[0].myContribution, "Built the API");
  assert.equal(data.profile.projects[0].githubLink, "https://github.com/example/app");
  assert.equal(data.profile.projects[0].demoLink, "https://example.com/demo");
  assert.equal(students.get(ownId).projects[0].contribution, "Built the API");
  assert.equal(students.get(ownId).projects[0].url, "https://github.com/example/app");
});

test("saves and validates new public profile fields", async () => {
  const response = await call("/api/profile", { method: "PUT", body: { name: "Profile Tester", college: "Example College", homeCity: "Pune", homeState: "Maharashtra", country: "India", bio: "A builder.", linkedinUrl: "https://linkedin.com/in/test", preferredRoles: ["Frontend", "ML/AI"] } });
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.profile.homeCity, "Pune");
  assert.deepEqual(data.profile.preferredRoles, ["Frontend", "ML/AI"]);
  assert.equal((await call("/api/profile", { method: "PUT", body: { name: "Profile Tester", linkedinUrl: "http://linkedin.com/in/nope" } })).status, 400);
  assert.equal((await call("/api/profile", { method: "PUT", body: { name: "Profile Tester", preferredRoles: ["Frontend", "Wrong"] } })).status, 400);
});

test("saves profile travel and participation preferences", async () => {
  const response = await call("/api/profile", { method: "PUT", body: { name: "Profile Tester", participationModes: ["online", "in-person"], travelPreference: "state", preferredLocations: ["Pune", "Mumbai"], canContributeToCosts: true } });
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(data.profile.participationModes, ["online", "in-person"]);
  assert.equal(data.profile.travelPreference, "state");
  assert.deepEqual(data.profile.preferredLocations, ["Pune", "Mumbai"]);
  assert.equal(data.profile.canContributeToCosts, true);
  assert.equal((await call("/api/profile", { method: "PUT", body: { name: "Profile Tester", participationModes: ["onsite"] } })).status, 400);
});

test("public profile returns only safe public data and hides email without a shared team", async () => {
  students.set(otherId, makeStudent(otherId, { linkedinUrl: "javascript:alert(1)", projects: [{ title: "Demo", technologies: ["NodeJS"], contribution: "Built API", url: "javascript:alert(1)", demoLink: "https://demo.example" }] }));
  const response = await call(`/api/students/${otherId}/public-profile`);
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.profile.fullName, "Demo Teammate");
  assert.equal(data.profile.email, undefined);
  assert.equal(data.profile.linkedinUrl, "");
  assert.equal(data.profile.projects[0].url, "");
  assert.equal(data.profile.projects[0].demoLink, "https://demo.example");
  for (const secret of ["passwordHash", "role", "isDemo", "hidden@example.com"]) assert.equal(JSON.stringify(data).includes(secret), false);
});

test("public profile includes contact email only for teammates and hides ratings under three", async () => {
  Team.exists = async () => true;
  Rating.aggregate = async () => [{ average: 5, count: 2 }];
  const response = await call(`/api/students/${otherId}/public-profile`);
  const data = await response.json();
  assert.equal(data.profile.email, "hidden@example.com");
  assert.deepEqual(data.profile.ratingSummary, { average: null, count: 2, visible: false });
  Rating.aggregate = async () => [{ average: 4.2, count: 3 }];
  const rated = await (await call(`/api/students/${otherId}/public-profile`)).json();
  assert.deepEqual(rated.profile.ratingSummary, { average: 4.2, count: 3, visible: true });
});

test("public profile route requires login and hides missing or admin profiles", async () => {
  assert.equal((await call(`/api/students/${otherId}/public-profile`, { auth: false })).status, 401);
  assert.equal((await call(`/api/students/64b000000000000000000099/public-profile`)).status, 404);
  students.set(otherId, makeStudent(otherId, { role: "admin" }));
  assert.equal((await call(`/api/students/${otherId}/public-profile`)).status, 404);
});
