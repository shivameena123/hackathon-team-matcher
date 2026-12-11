import { Router } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import Hackathon from "../models/Hackathon.js";
import Invitation from "../models/Invitation.js";
import JoinRequest from "../models/JoinRequest.js";
import Rating from "../models/Rating.js";
import Student from "../models/Student.js";
import Task from "../models/Task.js";
import Team from "../models/Team.js";
import { requireAuth } from "../middleware/auth.js";
import { normalizeSkills, skillComparisonKey } from "../utils/skills.js";
import { profileCompleteness, chooseStudentNextStep, chooseAdminNextStep } from "../services/dashboardService.js";

const router = Router();
const dashboardLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (request) => request.user?._id ? String(request.user._id) : ipKeyGenerator(request.ip),
  message: { message: "Too many dashboard requests. Please try again in 15 minutes." },
});
const sameId = (left, right) => String(left?._id ?? left) === String(right?._id ?? right);
const membersFor = (team) => {
  const members = Array.isArray(team.members) ? [...team.members] : [];
  if (team.leaderId && !members.some((id) => sameId(id, team.leaderId))) members.unshift(team.leaderId);
  return members;
};
const teamName = (team) => team.name || team.projectName || "Hackathon team";

async function studentDashboard(student) {
  const now = new Date();
  const userId = student._id;
  const profile = profileCompleteness(student);
  const [teamDocs, invitationPending, myRequestPending, leaderTeamIds, openTasks, overdueCount, nextTasks, ratingAggregate] = await Promise.all([
    Team.find({ $or: [{ leaderId: userId }, { members: userId }] }).sort({ createdAt: -1 }).limit(10).lean(),
    Invitation.countDocuments({ invitedStudentId: userId, status: "pending", expiresAt: { $gt: now } }),
    JoinRequest.countDocuments({ studentId: userId, status: "pending", expiresAt: { $gt: now } }),
    Team.distinct("_id", { leaderId: userId }),
    Task.countDocuments({ assigneeId: userId, status: { $in: ["todo", "doing"] } }),
    Task.countDocuments({ assigneeId: userId, status: { $in: ["todo", "doing"] }, dueDate: { $lt: now } }),
    Task.find({ assigneeId: userId, status: { $in: ["todo", "doing"] }, dueDate: { $ne: null } }).select("title teamId dueDate").sort({ dueDate: 1, _id: 1 }).limit(5).lean(),
    Rating.aggregate([{ $match: { toStudentId: userId } }, { $group: { _id: null, average: { $avg: "$score" }, count: { $sum: 1 } } }]),
  ]);
  const leaderRequestPending = leaderTeamIds.length ? await JoinRequest.countDocuments({ teamId: { $in: leaderTeamIds }, status: "pending", expiresAt: { $gt: now } }) : 0;
  const listedTeams = teamDocs;
  const allMemberIds = [...new Set(listedTeams.flatMap(membersFor).map(String))];
  const eventIds = [...new Set(listedTeams.map((team) => String(team.eventId)))];
  const listedTeamIds = listedTeams.map((team) => team._id);
  const [memberStudents, hackathons, taskGroups, openTeamTasks] = await Promise.all([
    allMemberIds.length ? Student.find({ _id: { $in: allMemberIds } }).select("_id skills").lean() : [],
    eventIds.length ? Hackathon.find({ _id: { $in: eventIds } }).select("_id name problemStatements").lean() : [],
    listedTeamIds.length ? Task.aggregate([
      { $match: { teamId: { $in: listedTeamIds }, assigneeId: userId, status: { $in: ["todo", "doing"] } } },
      { $group: { _id: "$teamId", count: { $sum: 1 } } },
    ]) : [],
    nextTasks.length ? Team.find({ _id: { $in: [...new Set(nextTasks.map((task) => task.teamId))] } }).select("_id name projectName").lean() : [],
  ]);
  const studentById = new Map(memberStudents.map((member) => [String(member._id), member]));
  const eventById = new Map(hackathons.map((event) => [String(event._id), event]));
  const taskCountByTeam = new Map(taskGroups.map((item) => [String(item._id), item.count]));
  const teamById = new Map([...listedTeams, ...openTeamTasks].map((team) => [String(team._id), team]));
  const teams = listedTeams.map((team) => {
    const members = membersFor(team);
    const skillKeys = new Set(members.flatMap((memberId) => normalizeSkills(studentById.get(String(memberId))?.skills || []).map(skillComparisonKey)));
    const missingSkillsCount = normalizeSkills(team.requiredSkills || []).filter((skill) => !skillKeys.has(skillComparisonKey(skill))).length;
    const problem = (eventById.get(String(team.eventId))?.problemStatements || []).find((item) => sameId(item._id, team.problemStatementId));
    return {
      id: String(team._id), name: teamName(team), eventName: eventById.get(String(team.eventId))?.name || "Hackathon",
      problemStatement: problem ? { id: String(problem._id), title: problem.title } : null,
      status: team.status === "recruiting" ? "open" : team.status, memberCount: members.length, maxSize: team.maxSize,
      isLeader: sameId(team.leaderId, userId), openTasks: taskCountByTeam.get(String(team._id)) || 0, missingSkillsCount,
    };
  });
  const tasks = nextTasks.map((task) => {
    const parentTeam = teamById.get(String(task.teamId));
    return { id: String(task._id), title: task.title, teamName: parentTeam ? teamName(parentTeam) : "Hackathon team", dueDate: task.dueDate, overdue: new Date(task.dueDate) < now, teamId: String(task.teamId) };
  });
  const summary = ratingAggregate[0];
  const ratingCount = summary?.count || 0;
  const rating = { average: ratingCount >= 3 ? Math.round(summary.average * 10) / 10 : null, count: ratingCount, visible: ratingCount >= 3 };
  const firstOverdue = tasks.find((task) => task.overdue);
  const nextStep = chooseStudentNextStep({ completeness: profile.completeness, invitationPending, leaderRequestPending, availability: profile.availability, teamCount: teams.length, overdueCount, overdueTeamId: firstOverdue?.teamId });
  return {
    role: "student", profile,
    teams,
    invitations: { pending: invitationPending }, myRequests: { pending: myRequestPending }, leaderRequests: { pending: leaderRequestPending },
    tasks: { open: openTasks, overdue: overdueCount, next: tasks.map(({ teamId: _teamId, ...task }) => task) },
    rating, nextStep,
  };
}

async function adminDashboard() {
  const [pending, approved, rejected, students, totalTeams, openTeams, fullTeams, closedTeams, recentPending] = await Promise.all([
    Hackathon.countDocuments({ status: "pending" }), Hackathon.countDocuments({ status: "approved" }), Hackathon.countDocuments({ status: "rejected" }),
    Student.countDocuments({ role: "student" }), Team.countDocuments({}), Team.countDocuments({ status: "recruiting" }), Team.countDocuments({ status: "full" }), Team.countDocuments({ status: "closed" }),
    Hackathon.find({ status: "pending" }).select("name organizer createdAt").sort({ createdAt: -1 }).limit(5).lean(),
  ]);
  return {
    role: "admin",
    hackathons: { pending, approved, rejected },
    students: { total: students },
    teams: { total: totalTeams, open: openTeams, full: fullTeams, closed: closedTeams },
    recentPending: recentPending.map((event) => ({ id: String(event._id), name: event.name, organizer: event.organizer || "Organizer not listed", createdAt: event.createdAt })),
    nextStep: chooseAdminNextStep(pending),
  };
}

router.get("/dashboard", requireAuth, dashboardLimiter, async (request, response) => {
  try {
    const dashboard = request.user.role === "admin" ? await adminDashboard() : await studentDashboard(request.user);
    return response.json(dashboard);
  } catch {
    return response.status(500).json({ message: "Could not load your dashboard." });
  }
});

export { studentDashboard, adminDashboard };
export default router;
