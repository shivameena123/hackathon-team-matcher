import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import Hackathon from "../src/models/Hackathon.js";
import Student from "../src/models/Student.js";
import hackathonRoutes from "../src/routes/hackathonRoutes.js";

process.env.JWT_SECRET = "hackathon-tests-secret-at-least-32-characters";
const studentId = "64c000000000000000000001";
const adminId = "64c000000000000000000002";
const strangerId = "64c000000000000000000003";
const app = express();
app.use(express.json());
app.use("/api/hackathons", hackathonRoutes);
const server = app.listen(0);
let url;
let originals;
let records;
let idCounter;

const users = new Map([
  [studentId, { _id: studentId, fullName: "A Student", role: "student" }],
  [adminId, { _id: adminId, fullName: "An Admin", role: "admin" }],
  [strangerId, { _id: strangerId, fullName: "Another Student", role: "student" }],
]);

function makeEvent(data) {
  const id = data._id || `65c0000000000000000000${String(++idCounter).padStart(2, "0")}`;
  const event = { _id: id, createdAt: data.createdAt || new Date("2026-10-01T00:00:00.000Z"), updatedAt: new Date(), ...data };
  event.toObject = () => Object.fromEntries(Object.entries(event).filter(([key]) => key !== "toObject" && key !== "save" && key !== "deleteOne"));
  event.save = async () => { event.updatedAt = new Date(); return event; };
  event.deleteOne = async () => { records.delete(String(event._id)); };
  return event;
}

function matches(event, query = {}) {
  if (typeof query.status === "string" && event.status !== query.status) return false;
  if (query.createdBy && String(event.createdBy) !== String(query.createdBy)) return false;
  if (query.startDate && new Date(event.startDate).getTime() !== new Date(query.startDate).getTime()) return false;
  if (query.name instanceof RegExp && !query.name.test(event.name)) return false;
  if (query._id?.$ne && String(event._id) === String(query._id.$ne)) return false;
  if (query.status?.$in && !query.status.$in.includes(event.status)) return false;
  if (query.endDate?.$gte && new Date(event.endDate) < query.endDate.$gte) return false;
  if (query.mode && event.mode !== query.mode) return false;
  if (query.city instanceof RegExp && !query.city.test(event.city || "")) return false;
  if (query.state instanceof RegExp && !query.state.test(event.state || "")) return false;
  if (query.themes instanceof RegExp && !(event.themes || []).some((item) => query.themes.test(item))) return false;
  if (query.requiredSkills instanceof RegExp && !(event.requiredSkills || []).some((item) => query.requiredSkills.test(item))) return false;
  return true;
}

function findQuery(query = {}) {
  let sortSpec = {};
  let skipCount = 0;
  let limitCount = Infinity;
  let shouldPopulate = false;
  const chain = {
    populate() { shouldPopulate = true; return chain; },
    select() { return chain; },
    sort(spec) { sortSpec = spec; return chain; },
    skip(count) { skipCount = count; return chain; },
    limit(count) { limitCount = count; return chain; },
    async lean() {
      const result = [...records.values()].filter((event) => matches(event, query));
      for (const [key, direction] of Object.entries(sortSpec)) result.sort((a, b) => direction * (new Date(a[key]) - new Date(b[key])));
      const selected = result.slice(skipCount, skipCount + limitCount).map((event) => {
        const plain = event.toObject();
        if (shouldPopulate && users.has(String(plain.createdBy))) plain.createdBy = users.get(String(plain.createdBy));
        return plain;
      });
      return selected;
    },
  };
  return chain;
}

before(() => {
  url = `http://127.0.0.1:${server.address().port}`;
  originals = {
    studentFindById: Student.findById,
    find: Hackathon.find,
    countDocuments: Hackathon.countDocuments,
    exists: Hackathon.exists,
    create: Hackathon.create,
    findById: Hackathon.findById,
    findOneAndUpdate: Hackathon.findOneAndUpdate,
  };
  Student.findById = async (id) => users.get(String(id)) || null;
  Hackathon.find = (query) => findQuery(query);
  Hackathon.countDocuments = async (query) => [...records.values()].filter((event) => matches(event, query)).length;
  Hackathon.exists = async (query) => [...records.values()].some((event) => matches(event, query));
  Hackathon.create = async (data) => { const event = makeEvent(data); records.set(String(event._id), event); return event; };
  Hackathon.findById = async (id) => records.get(String(id)) || null;
  Hackathon.findOneAndUpdate = async (filter, update) => {
    const event = records.get(String(filter._id));
    if (!event || event.status !== filter.status) return null;
    Object.assign(event, update.$set);
    return event;
  };
});

beforeEach(() => { records = new Map(); idCounter = 0; });
after(() => {
  Student.findById = originals.studentFindById;
  Hackathon.find = originals.find;
  Hackathon.countDocuments = originals.countDocuments;
  Hackathon.exists = originals.exists;
  Hackathon.create = originals.create;
  Hackathon.findById = originals.findById;
  Hackathon.findOneAndUpdate = originals.findOneAndUpdate;
  server.close();
});

const authToken = (id) => jwt.sign({ sub: id }, process.env.JWT_SECRET, { expiresIn: "7d" });
const goodBody = (overrides = {}) => ({
  title: "Campus Build Day",
  organizerName: "Student Club",
  description: "Build a useful campus tool.",
  themes: ["Education"],
  requiredSkills: ["NodeJS", "node", "ReactJS"],
  mode: "online",
  location: "",
  startDate: "2030-08-10T00:00:00.000Z",
  endDate: "2030-08-12T00:00:00.000Z",
  registrationDeadline: "2030-08-01T00:00:00.000Z",
  teamSizeMin: 2,
  teamSizeMax: 5,
  registrationLink: "https://example.com/register",
  ...overrides,
});

async function call(path, { method = "GET", userId, body, query = "" } = {}) {
  const token = userId ? authToken(userId) : "";
  const response = await fetch(`${url}/api/hackathons${path}${query}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, data: await response.json() };
}

test("public list contains approved items only and hides moderation fields", async () => {
  records.set("approved", makeEvent({ _id: "65c000000000000000000001", name: "Approved Build", mode: "online", status: "approved", startDate: new Date("2030-08-10"), endDate: new Date("2030-08-12"), themes: ["Education"], requiredSkills: ["react"], createdBy: studentId, reviewedBy: adminId, originalEmailText: "secret email" }));
  records.set("pending", makeEvent({ _id: "65c000000000000000000002", name: "Pending Build", status: "pending", startDate: new Date("2030-08-11"), endDate: new Date("2030-08-12") }));
  const { status, data } = await call("/");
  assert.equal(status, 200);
  assert.equal(data.items.length, 1);
  assert.equal(data.items[0].title, "Approved Build");
  for (const key of ["originalEmailText", "createdBy", "reviewedBy", "reviewedAt", "rejectionReason"]) assert.equal(key in data.items[0], false);
});

test("public hackathon filters accept city, state and attendable-only and return compatibility", async () => {
  records.set("pune", makeEvent({ _id: "65c000000000000000000021", name: "Pune Build", mode: "in-person", city: "Pune", state: "Maharashtra", country: "India", status: "approved", startDate: new Date("2030-08-10"), endDate: new Date("2030-08-12") }));
  records.set("online", makeEvent({ _id: "65c000000000000000000022", name: "Online Build", mode: "online", status: "approved", startDate: new Date("2030-08-10"), endDate: new Date("2030-08-12") }));
  const city = await call("/?city=pUne&state=maharashtra");
  assert.equal(city.status, 200);
  assert.equal(city.data.items.length, 1);
  assert.equal(city.data.items[0].eventCompatibility.status, "unknown");
  users.get(studentId).homeCity = "Pune";
  const attend = await call("/", { userId: studentId, query: "?attend=true" });
  assert.ok(attend.data.items.some((event) => event.eventCompatibility.status === "local"));
  assert.equal(attend.data.items.some((event) => event.eventCompatibility.status === "cannot_travel"), false);
  delete users.get(studentId).homeCity;
});

test("student submissions remain pending despite a client approval status", async () => {
  const { status, data } = await call("/", { method: "POST", userId: studentId, body: goodBody({ status: "approved", createdBy: adminId, reviewedBy: adminId, reviewedAt: new Date(), rejectionReason: "fake" }) });
  assert.equal(status, 201);
  assert.equal(data.hackathon.status, "pending");
  assert.equal(String(records.get(data.hackathon.id).createdBy), studentId);
  assert.equal(records.get(data.hackathon.id).reviewedBy, undefined);
  assert.deepEqual(data.hackathon.requiredSkills, ["Node.js", "React"]);
});

test("students cannot review or view the admin pending queue", async () => {
  assert.equal((await call("/pending", { userId: studentId })).status, 403);
  assert.equal((await call("/65c000000000000000000099/status", { method: "PATCH", userId: studentId, body: { status: "approved" } })).status, 403);
});

test("admin can approve and reject pending events, and review cannot be repeated", async () => {
  const approveId = "65c000000000000000000011";
  const rejectId = "65c000000000000000000012";
  records.set(approveId, makeEvent({ _id: approveId, name: "Approve me", status: "pending", createdBy: studentId }));
  records.set(rejectId, makeEvent({ _id: rejectId, name: "Reject me", status: "pending", createdBy: studentId }));
  assert.equal((await call(`/${approveId}/status`, { method: "PATCH", userId: adminId, body: { status: "approved" } })).status, 200);
  const missingReason = await call(`/${rejectId}/status`, { method: "PATCH", userId: adminId, body: { status: "rejected" } });
  assert.equal(missingReason.status, 400);
  assert.equal(missingReason.data.field, "rejectionReason");
  const rejected = await call(`/${rejectId}/status`, { method: "PATCH", userId: adminId, body: { status: "rejected", rejectionReason: "Please add a working registration link." } });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.data.hackathon.rejectionReason, "Please add a working registration link.");
  assert.equal((await call(`/${approveId}/status`, { method: "PATCH", userId: adminId, body: { status: "rejected", rejectionReason: "Changed my mind" } })).status, 409);
});

test("pending detail is hidden from other students but visible to its creator", async () => {
  const id = "65c000000000000000000021";
  records.set(id, makeEvent({ _id: id, name: "Private pending", status: "pending", createdBy: studentId }));
  assert.equal((await call(`/${id}`, { userId: strangerId })).status, 404);
  assert.equal((await call(`/${id}`, { userId: studentId })).status, 200);
});

test("rejects invalid dates, team sizes and registration links with field errors", async () => {
  const cases = [
    [goodBody({ endDate: "2030-08-09T00:00:00.000Z" }), "endDate"],
    [goodBody({ registrationDeadline: "2030-08-11T00:00:00.000Z" }), "registrationDeadline"],
    [goodBody({ teamSizeMin: 6, teamSizeMax: 5 }), "teamSizeMin"],
    [goodBody({ registrationLink: "javascript:alert(1)" }), "registrationLink"],
  ];
  for (const [body, field] of cases) {
    const result = await call("/", { method: "POST", userId: studentId, body });
    assert.equal(result.status, 400);
    assert.equal(result.data.field, field);
  }
});

test("rejects duplicate title and start date ignoring title case", async () => {
  const first = await call("/", { method: "POST", userId: studentId, body: goodBody() });
  assert.equal(first.status, 201);
  const duplicate = await call("/", { method: "POST", userId: strangerId, body: goodBody({ title: "campus build day" }) });
  assert.equal(duplicate.status, 409);
  assert.match(duplicate.data.message, /already exists/i);
});

test("admin-created hackathons are immediately approved", async () => {
  const { status, data } = await call("/", { method: "POST", userId: adminId, body: goodBody() });
  assert.equal(status, 201);
  assert.equal(data.hackathon.status, "approved");
  assert.equal(String(records.get(data.hackathon.id).reviewedBy), adminId);
});

test("extract route validates a mocked AI result without calling a real provider", async () => {
  const originalFetch = global.fetch;
  const originalEnv = { provider: process.env.AI_PROVIDER, key: process.env.AI_API_KEY, model: process.env.AI_MODEL };
  process.env.AI_PROVIDER = "openai"; process.env.AI_API_KEY = "mock-key"; process.env.AI_MODEL = "mock-model";
  global.fetch = async (input, options) => {
    if (!String(input).includes("api.openai.com")) return originalFetch(input, options);
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ title: " Extracted Event ", description: "A build day.", themes: ["Education"], startDate: "2031-02-01", endDate: "2031-02-02", registrationDeadline: "2031-01-20", mode: "online", location: null, teamSizeMin: 2, teamSizeMax: 4, requiredSkills: ["NodeJS", "node"], problemStatements: [{ title: "Accessible campus", description: "Make travel easier.", suggestedSkills: ["node js", "NodeJS", "reactjs"] }], registrationLink: "https://example.com/apply", organizerName: "Campus Club" }) } }] }) };
  };
  try {
    const result = await call("/extract", { method: "POST", userId: studentId, body: { emailText: "Untrusted sample email text" } });
    assert.equal(result.status, 200);
    assert.equal(result.data.fields.title, "Extracted Event");
    assert.deepEqual(result.data.fields.requiredSkills, ["Node.js"]);
    assert.deepEqual(result.data.fields.problemStatements[0].suggestedSkills, ["Node.js", "React"]);
    assert.equal(result.data.fields.problemStatements[0].title, "Accessible campus");
    assert.equal(result.data.fields.startDate, "2031-02-01T00:00:00.000Z");
    assert.equal(records.size, 0);
  } finally {
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries({ AI_PROVIDER: originalEnv.provider, AI_API_KEY: originalEnv.key, AI_MODEL: originalEnv.model })) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test("extract route returns configured message when AI key is missing", async () => {
  const originalKey = process.env.AI_API_KEY;
  delete process.env.AI_API_KEY;
  try {
    const result = await call("/extract", { method: "POST", userId: studentId, body: { emailText: "Sample email" } });
    assert.equal(result.status, 503);
    assert.equal(result.data.message, "Email extraction is not configured");
  } finally { if (originalKey === undefined) delete process.env.AI_API_KEY; else process.env.AI_API_KEY = originalKey; }
});
