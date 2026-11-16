import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import Hackathon from "../src/models/Hackathon.js";
import Student from "../src/models/Student.js";
import Task from "../src/models/Task.js";
import Team from "../src/models/Team.js";
import taskRoutes from "../src/routes/taskRoutes.js";

process.env.JWT_SECRET = "task-route-tests-secret-with-at-least-32-characters";
const leaderId = "64c000000000000000000301";
const memberId = "64c000000000000000000302";
const otherMemberId = "64c000000000000000000303";
const outsiderId = "64c000000000000000000304";
const eventId = "65c000000000000000000301";
const teamId = "66c000000000000000000301";
const missingTeamId = "66c000000000000000000399";
const studentRecords = [
  { _id: leaderId, fullName: "Team Leader", email: "leader@private.test", role: "student" },
  { _id: memberId, fullName: "Mina Member", email: "mina@private.test", role: "student" },
  { _id: otherMemberId, fullName: "Other Member", email: "other@private.test", role: "student" },
  { _id: outsiderId, fullName: "Outside Person", email: "outside@private.test", role: "student" },
];
let team, tasks, originals, url, taskCounter;
const app = express(); app.use(express.json()); app.use("/api", taskRoutes);
const server = app.listen(0);
const clone = (value) => {
  if (value == null || typeof value !== "object") return value;
  if (value instanceof Date) return new Date(value);
  if (Array.isArray(value)) return value.map(clone);
  return Object.fromEntries(Object.entries(value).filter(([, item]) => typeof item !== "function").map(([key, item]) => [key, clone(item)]));
};
const same = (a, b) => String(a?._id ?? a) === String(b?._id ?? b);
function query(value) {
  return { select() { return this; }, sort() { return this; }, limit(count) { if (Array.isArray(value)) value = value.slice(0, count); return this; }, lean() { return Promise.resolve(clone(value)); }, then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); } };
}
const token = (id) => jwt.sign({ sub: id }, process.env.JWT_SECRET);
async function request(path, { id = outsiderId, method = "GET", body, auth = true } = {}) {
  return fetch(`${url}${path}`, { method, headers: { ...(auth ? { authorization: `Bearer ${token(id)}` } : {}), ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
function newTask(data) { return { _id: `77c0000000000000000003${String(++taskCounter).padStart(2, "0")}`, status: "todo", description: "", assigneeId: null, completedAt: null, createdAt: new Date(), ...data }; }

before(() => {
  url = `http://127.0.0.1:${server.address().port}`;
  originals = {
    studentFindById: Student.findById, studentFind: Student.find,
    teamFindById: Team.findById, teamFind: Team.find,
    hackathonFind: Hackathon.find,
    taskFind: Task.find, taskFindById: Task.findById, taskCreate: Task.create, taskCount: Task.countDocuments,
    taskFindByIdAndUpdate: Task.findByIdAndUpdate, taskDeleteOne: Task.deleteOne,
  };
  Student.findById = (id) => studentRecords.find((student) => same(student._id, id)) || null;
  Student.find = (filter = {}) => query(studentRecords.filter((student) => !filter._id || filter._id.$in.some((id) => same(student._id, id))));
  Team.findById = (id) => query(same(id, teamId) ? team : null);
  Team.find = (filter = {}) => query([team].filter((item) => item && (!filter.$or || filter.$or.some((part) => same(part.leaderId ?? part.members, part.leaderId ? item.leaderId : memberId) || (part.members && item.members.some((id) => same(id, part.members)))))));
  Hackathon.find = () => query([{ _id: eventId, name: "Future Hackathon" }]);
  Task.find = (filter = {}) => {
    let found = tasks.filter((item) => {
      if (filter.teamId && filter.teamId.$in && !filter.teamId.$in.some((id) => same(item.teamId, id))) return false;
      if (filter.teamId && !filter.teamId.$in && !same(item.teamId, filter.teamId)) return false;
      if (filter.assigneeId && !same(item.assigneeId, filter.assigneeId)) return false;
      if (filter.status?.$in && !filter.status.$in.includes(item.status)) return false;
      return true;
    });
    found = [...found];
    return query(found);
  };
  Task.findById = (id) => query(tasks.find((item) => same(item._id, id)) || null);
  Task.countDocuments = async (filter) => tasks.filter((item) => same(item.teamId, filter.teamId)).length;
  Task.create = async (data) => { const item = newTask(data); tasks.push(item); return { ...item, toObject: () => clone(item) }; };
  Task.findByIdAndUpdate = (id, update) => {
    const item = tasks.find((entry) => same(entry._id, id));
    if (item) Object.assign(item, update.$set);
    return query(item || null);
  };
  Task.deleteOne = async (filter) => { const beforeLength = tasks.length; tasks = tasks.filter((item) => !same(item._id, filter._id)); return { deletedCount: beforeLength - tasks.length }; };
});

after(() => {
  server.close();
  Object.assign(Student, { findById: originals.studentFindById, find: originals.studentFind });
  Object.assign(Team, { findById: originals.teamFindById, find: originals.teamFind });
  Hackathon.find = originals.hackathonFind;
  Object.assign(Task, { find: originals.taskFind, findById: originals.taskFindById, create: originals.taskCreate, countDocuments: originals.taskCount, findByIdAndUpdate: originals.taskFindByIdAndUpdate, deleteOne: originals.taskDeleteOne });
});
beforeEach(() => {
  taskCounter = 0; tasks = [];
  team = { _id: teamId, eventId, name: "Build Crew", leaderId, members: [leaderId, memberId, otherMemberId], maxSize: 4, status: "recruiting" };
});

test("team task list requires login and team membership, returns safe assignee/creator names", async () => {
  assert.equal((await request(`/api/teams/${teamId}/tasks`, { auth: false })).status, 401);
  assert.equal((await request(`/api/teams/${missingTeamId}/tasks`)).status, 404);
  assert.equal((await request(`/api/teams/${teamId}/tasks`)).status, 403);
  tasks.push(newTask({ teamId, title: "Task", createdById: leaderId, assigneeId: memberId }));
  const response = await request(`/api/teams/${teamId}/tasks`, { id: memberId });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.items[0].assignee.fullName, "Mina Member");
  assert.equal(body.items[0].createdBy.fullName, "Team Leader");
  assert.ok(!JSON.stringify(body).includes("@private.test"));
  assert.ok(!JSON.stringify(body).includes("passwordHash"));
});

test("all task endpoints require login and reject missing teams or tasks", async () => {
  const paths = [
    [`/api/teams/${teamId}/tasks`, "GET", undefined],
    [`/api/teams/${teamId}/tasks`, "POST", { title: "Task" }],
    ["/api/tasks/77c000000000000000000399", "PATCH", { title: "Task" }],
    ["/api/tasks/77c000000000000000000399/status", "POST", { status: "done" }],
    ["/api/tasks/77c000000000000000000399", "DELETE", undefined],
    ["/api/tasks/mine", "GET", undefined],
  ];
  for (const [path, method, body] of paths) assert.equal((await request(path, { auth: false, method, body })).status, 401, `${method} ${path}`);
  assert.equal((await request(`/api/teams/${missingTeamId}/tasks`, { id: leaderId })).status, 404);
  assert.equal((await request(`/api/teams/${missingTeamId}/tasks`, { id: leaderId, method: "POST", body: { title: "Task" } })).status, 404);
  assert.equal((await request("/api/tasks/not-an-id", { id: leaderId, method: "PATCH", body: { title: "Task" } })).status, 404);
  assert.equal((await request("/api/tasks/not-an-id/status", { id: leaderId, method: "POST", body: { status: "done" } })).status, 404);
  assert.equal((await request("/api/tasks/not-an-id", { id: leaderId, method: "DELETE" })).status, 404);
  assert.equal((await request("/api/tasks/mine", { id: outsiderId })).status, 200);
});

test("leader may assign tasks to any current member; members may create self-assigned or unassigned tasks", async () => {
  const leaderCreated = await request(`/api/teams/${teamId}/tasks`, { id: leaderId, method: "POST", body: { title: "  <b>Build API</b> ", description: "  <i>Routes</i> ", assigneeId: otherMemberId } });
  const createdBody = await leaderCreated.json();
  assert.equal(leaderCreated.status, 201);
  assert.equal(createdBody.task.title, "Build API");
  assert.equal(createdBody.task.description, "Routes");
  assert.equal(createdBody.task.assignee.fullName, "Other Member");
  assert.ok(!JSON.stringify(createdBody).includes("@private.test"));
  const memberCreated = await request(`/api/teams/${teamId}/tasks`, { id: memberId, method: "POST", body: { title: "Fix tests", assigneeId: memberId } });
  assert.equal(memberCreated.status, 201);
  assert.equal((await request(`/api/teams/${teamId}/tasks`, { id: memberId, method: "POST", body: { title: "Assign someone", assigneeId: otherMemberId } })).status, 403);
  assert.equal((await request(`/api/teams/${teamId}/tasks`, { id: outsiderId, method: "POST", body: { title: "No access" } })).status, 403);
});

test("task creation validates required text, member assignees, dates, and the 100-task team limit", async () => {
  assert.equal((await request(`/api/teams/${teamId}/tasks`, { id: leaderId, method: "POST", body: { title: "   " } })).status, 400);
  assert.equal((await request(`/api/teams/${teamId}/tasks`, { id: leaderId, method: "POST", body: { title: "Task", assigneeId: outsiderId } })).status, 400);
  assert.equal((await request(`/api/teams/${teamId}/tasks`, { id: leaderId, method: "POST", body: { title: "Task", dueDate: "not a date" } })).status, 400);
  const past = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);
  assert.equal((await request(`/api/teams/${teamId}/tasks`, { id: leaderId, method: "POST", body: { title: "Task", dueDate: past } })).status, 400);
  tasks = Array.from({ length: 100 }, () => newTask({ teamId, title: "Existing", createdById: leaderId }));
  assert.equal((await request(`/api/teams/${teamId}/tasks`, { id: leaderId, method: "POST", body: { title: "One too many" } })).status, 400);
});

test("only leaders or current members can use task endpoints", async () => {
  const task = newTask({ teamId, title: "Private task", createdById: memberId, assigneeId: memberId }); tasks.push(task);
  assert.equal((await request(`/api/teams/${teamId}/tasks`, { id: outsiderId })).status, 403);
  assert.equal((await request(`/api/teams/${teamId}/tasks`, { id: outsiderId, method: "POST", body: { title: "No" } })).status, 403);
  assert.equal((await request(`/api/tasks/${task._id}`, { id: outsiderId, method: "PATCH", body: { title: "No" } })).status, 403);
  assert.equal((await request(`/api/tasks/${task._id}/status`, { id: outsiderId, method: "POST", body: { status: "done" } })).status, 403);
  assert.equal((await request(`/api/tasks/${task._id}`, { id: outsiderId, method: "DELETE" })).status, 403);
  assert.equal((await request("/api/tasks/mine", { id: outsiderId })).status, 200);
});

test("leader can edit any task; a member can edit only their own task details", async () => {
  const own = newTask({ teamId, title: "Old", createdById: memberId, assigneeId: otherMemberId }); tasks.push(own);
  const edited = await request(`/api/tasks/${own._id}`, { id: memberId, method: "PATCH", body: { title: "  <b>New title</b>", description: "Updated", dueDate: "2020-01-01" } });
  assert.equal(edited.status, 200);
  assert.equal((await edited.json()).task.title, "New title");
  assert.equal(own.dueDate.toISOString().slice(0, 10), "2020-01-01");
  assert.equal((await request(`/api/tasks/${own._id}`, { id: otherMemberId, method: "PATCH", body: { title: "Blocked" } })).status, 403);
  assert.equal((await request(`/api/tasks/${own._id}`, { id: memberId, method: "PATCH", body: { assigneeId: memberId } })).status, 403);
  const leaderEdit = await request(`/api/tasks/${own._id}`, { id: leaderId, method: "PATCH", body: { assigneeId: memberId } });
  assert.equal(leaderEdit.status, 200);
  assert.equal(own.assigneeId, memberId);
});

test("status permissions and completedAt stay in sync; invalid and missing tasks return clear errors", async () => {
  const assigned = newTask({ teamId, title: "Assigned", createdById: leaderId, assigneeId: memberId }); tasks.push(assigned);
  assert.equal((await request(`/api/tasks/${assigned._id}/status`, { id: otherMemberId, method: "POST", body: { status: "doing" } })).status, 403);
  assert.equal((await request(`/api/tasks/${assigned._id}/status`, { id: memberId, method: "POST", body: { status: "done" } })).status, 200);
  assert.ok(assigned.completedAt instanceof Date);
  await request(`/api/tasks/${assigned._id}/status`, { id: memberId, method: "POST", body: { status: "doing" } });
  assert.equal(assigned.completedAt, null);
  assert.equal((await request(`/api/tasks/not-an-id/status`, { id: leaderId, method: "POST", body: { status: "done" } })).status, 404);
  assert.equal((await request(`/api/tasks/${assigned._id}/status`, { id: memberId, method: "POST", body: { status: "blocked" } })).status, 400);
});

test("members delete only tasks they created while leaders may delete any task", async () => {
  const task = newTask({ teamId, title: "Created by leader", createdById: leaderId }); tasks.push(task);
  assert.equal((await request(`/api/tasks/${task._id}`, { id: memberId, method: "DELETE" })).status, 403);
  const deleted = await request(`/api/tasks/${task._id}`, { id: leaderId, method: "DELETE" });
  assert.equal(deleted.status, 200);
  assert.equal((await request(`/api/tasks/${task._id}`, { id: leaderId, method: "PATCH", body: { title: "Gone" } })).status, 404);
});

test("my tasks includes only assigned todo/doing work and returns team/event names", async () => {
  tasks.push(
    newTask({ teamId, title: "My todo", createdById: memberId, assigneeId: memberId, status: "todo" }),
    newTask({ teamId, title: "My done", createdById: leaderId, assigneeId: memberId, status: "done" }),
    newTask({ teamId, title: "Someone else", createdById: leaderId, assigneeId: otherMemberId, status: "doing" }),
  );
  const response = await request("/api/tasks/mine", { id: memberId });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body.items.map((task) => task.title), ["My todo"]);
  assert.equal(body.items[0].team.name, "Build Crew");
  assert.equal(body.items[0].eventName, "Future Hackathon");
  assert.ok(!JSON.stringify(body).includes("@private.test"));
});
