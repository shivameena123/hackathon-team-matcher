import { Router } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import Hackathon from "../models/Hackathon.js";
import Student from "../models/Student.js";
import Task from "../models/Task.js";
import Team from "../models/Team.js";
import { requireAuth } from "../middleware/auth.js";
import { membersForMatching } from "../services/matchingService.js";
import { logRouteError } from "../utils/routeErrors.js";

const router = Router();
const isId = (value) => /^[a-f\d]{24}$/i.test(String(value || ""));
const sameId = (left, right) => String(left?._id ?? left) === String(right?._id ?? right);
const statusOrder = { todo: 0, doing: 1, done: 2 };
const taskCreateQueues = new Map();
const writeLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 40, standardHeaders: "draft-8", legacyHeaders: false, keyGenerator: (request) => request.user?._id ? String(request.user._id) : ipKeyGenerator(request.ip), message: { message: "Too many task updates. Please try again later." } });

async function createTaskWithinTeamLimit(teamId, create) {
  const key = String(teamId);
  const previous = taskCreateQueues.get(key) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => { release = resolve; });
  taskCreateQueues.set(key, current);
  await previous;
  try {
    if (await Task.countDocuments({ teamId }) >= 100) throw Object.assign(new Error("This team has reached the 100-task limit."), { status: 400 });
    return await create();
  } finally {
    release();
    if (taskCreateQueues.get(key) === current) taskCreateQueues.delete(key);
  }
}

function plainText(value, field, maxLength, { required = false } = {}) {
  if (value === undefined) return undefined;
  if (typeof value !== "string") throw Object.assign(new Error(`${field} must be text.`), { status: 400 });
  const cleaned = value.replace(/<[^>]*>/g, "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  if (required && !cleaned) throw Object.assign(new Error(`${field} is required.`), { status: 400 });
  if (cleaned.length > maxLength) throw Object.assign(new Error(`${field} must be ${maxLength} characters or fewer.`), { status: 400 });
  return cleaned;
}

function parseDueDate(value, { allowPast = true } = {}) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const dateOnlyParts = typeof value === "string" ? value.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
  if (dateOnlyParts) {
    const [, yearText, monthText, dayText] = dateOnlyParts;
    const year = Number(yearText), month = Number(monthText), day = Number(dayText);
    const check = new Date(Date.UTC(year, month - 1, day));
    if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) throw Object.assign(new Error("Enter a valid due date."), { status: 400 });
  }
  const date = dateOnlyParts ? new Date(Date.UTC(Number(dateOnlyParts[1]), Number(dateOnlyParts[2]) - 1, Number(dateOnlyParts[3]))) : new Date(value);
  if (!Number.isFinite(date.getTime())) throw Object.assign(new Error("Enter a valid due date."), { status: 400 });
  if (!allowPast) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const selectedDay = dateOnlyParts ? new Date(Number(dateOnlyParts[1]), Number(dateOnlyParts[2]) - 1, Number(dateOnlyParts[3])) : new Date(date);
    if (!dateOnlyParts) selectedDay.setHours(0, 0, 0, 0);
    if (selectedDay < today) throw Object.assign(new Error("A new task cannot have a due date in the past."), { status: 400 });
  }
  return date;
}

function responseError(response, error, route) {
  if (error?.status) return response.status(error.status).json({ message: error.message });
  if (error?.name === "ValidationError" || error?.name === "CastError") return response.status(400).json({ message: "Check the task details and try again." });
  logRouteError(route, error);
  return response.status(500).json({ message: "Could not complete this task request." });
}

async function teamForUser(teamId, userId) {
  const team = await Team.findById(teamId).lean();
  if (!team) return { error: Object.assign(new Error("Team not found."), { status: 404 }) };
  const isLeader = sameId(team.leaderId, userId);
  const isMember = membersForMatching(team).some((id) => sameId(id, userId));
  if (!isLeader && !isMember) return { error: Object.assign(new Error("Only this team’s leader and members can use its task board."), { status: 403 }) };
  return { team, isLeader };
}

async function taskForUser(taskId, userId) {
  if (!isId(taskId)) return { error: Object.assign(new Error("Task not found."), { status: 404 }) };
  const task = await Task.findById(taskId).lean();
  if (!task) return { error: Object.assign(new Error("Task not found."), { status: 404 }) };
  const access = await teamForUser(task.teamId, userId);
  return access.error ? access : { ...access, task };
}

function validAssigneeId(value) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (!isId(value)) throw Object.assign(new Error("Choose a valid team member."), { status: 400 });
  return value;
}

async function assertAssigneeIsMember(team, assigneeId) {
  if (assigneeId == null) return;
  if (!membersForMatching(team).some((memberId) => sameId(memberId, assigneeId))) throw Object.assign(new Error("The assignee must be a current team member."), { status: 400 });
}

function safeTask(task, studentsById = new Map()) {
  const assignee = task.assigneeId ? studentsById.get(String(task.assigneeId)) : null;
  const creator = studentsById.get(String(task.createdById));
  return {
    id: String(task._id), teamId: String(task.teamId), title: task.title, description: task.description || "",
    assignee: assignee ? { id: String(assignee._id), fullName: assignee.fullName } : null,
    createdBy: creator ? { id: String(creator._id), fullName: creator.fullName } : null,
    status: task.status, dueDate: task.dueDate || null, completedAt: task.completedAt || null,
    createdAt: task.createdAt || null, updatedAt: task.updatedAt || null,
  };
}

async function studentMap(ids) {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  if (!unique.length) return new Map();
  const students = await Student.find({ _id: { $in: unique } }).select("fullName").lean();
  return new Map(students.map((student) => [String(student._id), student]));
}

router.get("/tasks/mine", requireAuth, async (request, response) => {
  try {
    const teams = await Team.find({ $or: [{ leaderId: request.user._id }, { members: request.user._id }] }).select("_id name projectName eventId").lean();
    if (!teams.length) return response.json({ items: [] });
    const openTasks = await Task.find({ teamId: { $in: teams.map((team) => team._id) }, assigneeId: request.user._id, status: { $in: ["todo", "doing"] } }).sort({ dueDate: 1, createdAt: -1 }).limit(50).lean();
    const [studentsById, events] = await Promise.all([
      studentMap(openTasks.flatMap((task) => [task.assigneeId, task.createdById])),
      Hackathon.find({ _id: { $in: [...new Set(teams.map((team) => String(team.eventId)))] } }).select("name").lean(),
    ]);
    const teamMap = new Map(teams.map((team) => [String(team._id), team]));
    const eventMap = new Map(events.map((event) => [String(event._id), event]));
    return response.json({ items: openTasks.map((task) => ({ ...safeTask(task, studentsById), team: { id: String(teamMap.get(String(task.teamId))._id), name: teamMap.get(String(task.teamId)).name || teamMap.get(String(task.teamId)).projectName || "Hackathon team" }, eventName: eventMap.get(String(teamMap.get(String(task.teamId)).eventId))?.name || "Hackathon" })) });
  } catch (error) { return responseError(response, error, "GET /api/tasks/mine"); }
});

router.get("/teams/:id/tasks", requireAuth, async (request, response) => {
  if (!isId(request.params.id)) return response.status(404).json({ message: "Team not found." });
  try {
    const access = await teamForUser(request.params.id, request.user._id);
    if (access.error) return responseError(response, access.error, "GET /api/teams/:id/tasks");
    const tasks = await Task.find({ teamId: access.team._id }).lean();
    tasks.sort((left, right) => statusOrder[left.status] - statusOrder[right.status] || (left.dueDate ? new Date(left.dueDate).getTime() : Infinity) - (right.dueDate ? new Date(right.dueDate).getTime() : Infinity) || new Date(right.createdAt || 0) - new Date(left.createdAt || 0));
    const studentsById = await studentMap(tasks.flatMap((task) => [task.assigneeId, task.createdById]));
    return response.json({ items: tasks.map((task) => safeTask(task, studentsById)) });
  } catch (error) { return responseError(response, error, "GET /api/teams/:id/tasks"); }
});

router.post("/teams/:id/tasks", requireAuth, writeLimiter, async (request, response) => {
  if (!isId(request.params.id)) return response.status(404).json({ message: "Team not found." });
  try {
    const access = await teamForUser(request.params.id, request.user._id);
    if (access.error) return responseError(response, access.error, "POST /api/teams/:id/tasks");
    const title = plainText(request.body?.title, "Task title", 100, { required: true });
    const description = plainText(request.body?.description ?? "", "Description", 500);
    const assigneeId = validAssigneeId(request.body?.assigneeId);
    if (!access.isLeader && assigneeId != null && !sameId(assigneeId, request.user._id)) return response.status(403).json({ message: "Members can create tasks for themselves or leave them unassigned." });
    await assertAssigneeIsMember(access.team, assigneeId);
    const dueDate = parseDueDate(request.body?.dueDate, { allowPast: false });
    const task = await createTaskWithinTeamLimit(access.team._id, () => Task.create({ teamId: access.team._id, title, description, assigneeId: assigneeId ?? null, createdById: request.user._id, dueDate: dueDate ?? null }));
    const map = await studentMap([task.assigneeId, task.createdById]);
    return response.status(201).json({ task: safeTask(task.toObject ? task.toObject() : task, map) });
  } catch (error) { return responseError(response, error, "POST /api/teams/:id/tasks"); }
});

router.patch("/tasks/:id", requireAuth, writeLimiter, async (request, response) => {
  try {
    const access = await taskForUser(request.params.id, request.user._id);
    if (access.error) return responseError(response, access.error, "PATCH /api/tasks/:id");
    const { task, team, isLeader } = access;
    if (!isLeader && !sameId(task.createdById, request.user._id)) return response.status(403).json({ message: "You can only edit task details for tasks you created." });
    const fields = Object.keys(request.body || {});
    if (!fields.length || fields.some((field) => !["title", "description", "assigneeId", "dueDate"].includes(field))) return response.status(400).json({ message: "Choose valid task fields to update." });
    if (!isLeader && fields.some((field) => field === "assigneeId")) return response.status(403).json({ message: "Only the team leader can change a task assignee." });
    const update = {};
    if ("title" in request.body) update.title = plainText(request.body.title, "Task title", 100, { required: true });
    if ("description" in request.body) update.description = plainText(request.body.description, "Description", 500);
    if ("assigneeId" in request.body) { update.assigneeId = validAssigneeId(request.body.assigneeId); await assertAssigneeIsMember(team, update.assigneeId); }
    if ("dueDate" in request.body) update.dueDate = parseDueDate(request.body.dueDate);
    const updated = await Task.findByIdAndUpdate(task._id, { $set: update }, { returnDocument: "after", runValidators: true }).lean();
    const map = await studentMap([updated.assigneeId, updated.createdById]);
    return response.json({ task: safeTask(updated, map) });
  } catch (error) { return responseError(response, error, "PATCH /api/tasks/:id"); }
});

router.post("/tasks/:id/status", requireAuth, writeLimiter, async (request, response) => {
  try {
    const access = await taskForUser(request.params.id, request.user._id);
    if (access.error) return responseError(response, access.error, "POST /api/tasks/:id/status");
    const { task, isLeader } = access;
    if (!isLeader && task.assigneeId && !sameId(task.assigneeId, request.user._id)) return response.status(403).json({ message: "You can update the status of tasks assigned to you or left unassigned." });
    const status = request.body?.status;
    if (!["todo", "doing", "done"].includes(status)) return response.status(400).json({ message: "Choose todo, doing or done." });
    const updated = await Task.findByIdAndUpdate(task._id, { $set: { status, completedAt: status === "done" ? (task.completedAt || new Date()) : null } }, { returnDocument: "after", runValidators: true }).lean();
    const map = await studentMap([updated.assigneeId, updated.createdById]);
    return response.json({ task: safeTask(updated, map) });
  } catch (error) { return responseError(response, error, "POST /api/tasks/:id/status"); }
});

router.delete("/tasks/:id", requireAuth, writeLimiter, async (request, response) => {
  try {
    const access = await taskForUser(request.params.id, request.user._id);
    if (access.error) return responseError(response, access.error, "DELETE /api/tasks/:id");
    if (!access.isLeader && !sameId(access.task.createdById, request.user._id)) return response.status(403).json({ message: "You can only delete tasks you created." });
    await Task.deleteOne({ _id: access.task._id });
    return response.json({ message: "Task deleted." });
  } catch (error) { return responseError(response, error, "DELETE /api/tasks/:id"); }
});

export default router;
