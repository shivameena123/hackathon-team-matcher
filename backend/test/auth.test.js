import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import bcrypt from "bcryptjs";
import Student from "../src/models/Student.js";
import authRoutes from "../src/routes/authRoutes.js";

process.env.JWT_SECRET = "unit-test-secret-that-is-long-enough";
const app = express();
app.use(express.json());
app.use("/api/auth", authRoutes);
const server = app.listen(0);
let url;
const records = new Map();
let originals;

function doc(data) {
  return { _id: data._id || "student-test-id", fullName: data.fullName, email: data.email, passwordHash: data.passwordHash, role: data.role || "student", college: data.college, year: data.year, skills: [], interests: [] };
}

before(() => {
  url = `http://127.0.0.1:${server.address().port}`;
  originals = { exists: Student.exists, create: Student.create, findOne: Student.findOne, findById: Student.findById };
  Student.exists = async ({ email }) => records.has(email);
  Student.create = async (data) => { const created = doc({ ...data, _id: `id-${data.email}` }); records.set(data.email, created); return created; };
  Student.findOne = (query) => ({ select: async () => records.get(query.email) || null });
  Student.findById = async (id) => [...records.values()].find((student) => student._id === id) || null;
});

after(() => {
  Object.assign(Student, originals);
  server.close();
});

async function request(path, body, token) {
  return fetch(`${url}${path}`, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
}

test("registers a student and ignores a client supplied admin role", async () => {
  const response = await request("/api/auth/register", { name: "Test Student", email: "STUDENT@example.com", password: "Testpass1", role: "admin" });
  assert.equal(response.status, 201);
  const { user } = await response.json();
  assert.equal(user.email, "student@example.com");
  assert.equal(user.role, "student");
  assert.equal("passwordHash" in user, false);
});

test("rejects duplicate email with a clear message", async () => {
  const response = await request("/api/auth/register", { name: "Another", email: "student@example.com", password: "Testpass1" });
  assert.equal(response.status, 409);
  assert.equal((await response.json()).message, "Email already registered");
});

test("rejects a weak password", async () => {
  const response = await request("/api/auth/register", { name: "Weak", email: "weak@example.com", password: "password" });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).field, "password");
});

test("logs in and returns a signed token without password hash", async () => {
  const response = await request("/api/auth/login", { email: "student@example.com", password: "Testpass1" });
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.ok(data.token);
  assert.equal("passwordHash" in data.user, false);
});

test("uses a generic error for a wrong password", async () => {
  const response = await request("/api/auth/login", { email: "student@example.com", password: "Wrongpass2" });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).message, "Invalid email or password");
});

test("rejects missing and invalid tokens", async () => {
  assert.equal((await request("/api/auth/me")).status, 401);
  assert.equal((await request("/api/auth/me", null, "not-a-token")).status, 401);
});

test("denies admin-only route to a student", async () => {
  const login = await (await request("/api/auth/login", { email: "student@example.com", password: "Testpass1" })).json();
  assert.equal((await request("/api/auth/admin-check", null, login.token)).status, 403);
});

test("logs in the matching password stored as a bcrypt hash", async () => {
  const existing = records.get("student@example.com");
  assert.equal(await bcrypt.compare("Testpass1", existing.passwordHash), true);
});
