import { Router } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import Hackathon from "../models/Hackathon.js";
import Invitation from "../models/Invitation.js";
import JoinRequest from "../models/JoinRequest.js";
import Student from "../models/Student.js";
import Team from "../models/Team.js";
import { requireAuth } from "../middleware/auth.js";
import { findMissingSkills, membersForMatching } from "../services/matchingService.js";
import { joinTeam, leaveTeam } from "../services/teamMembership.js";
import { normalizeSkills, skillComparisonKey } from "../utils/skills.js";
import { logRouteError } from "../utils/routeErrors.js";
import { findStudentTeamForSlot, studentHasTeamForSlot } from "../services/teamSlots.js";
import { eventCompatibility } from "../services/eventCompatibility.js";

const router = Router();
const validId = (id) => /^[a-f\d]{24}$/i.test(String(id || ""));
const sameId = (a, b) => String(a?._id ?? a) === String(b?._id ?? b);
const members = (team) => membersForMatching(team);
const nameOf = (team) => team?.name || team?.projectName || "Hackathon team";
const dateIso = (date) => date ? new Date(date).toISOString() : null;
const userRateLimit = (limit, message) => rateLimit({ windowMs: 15 * 60 * 1000, limit, standardHeaders: "draft-8", legacyHeaders: false, keyGenerator: (request) => request.user?._id ? String(request.user._id) : ipKeyGenerator(request.ip), message: { message } });
const joinLimiter = userRateLimit(20, "Too many join requests. Please try again in 15 minutes.");
const readLimiter = userRateLimit(60, "Too many team requests. Please try again later.");

function cleanMessage(value) {
  if (value === undefined) return undefined;
  if (typeof value !== "string") throw Object.assign(new Error("Message must be plain text."), { status: 400 });
  const message = value.replace(/<[^>]*>/g, "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  if (message.length > 300) throw Object.assign(new Error("Messages can be at most 300 characters."), { status: 400 });
  return message;
}
function sendError(response, error, route) {
  if (error?.status) return response.status(error.status).json({ message: error.message });
  if (error?.code === 11000) return response.status(409).json({ message: "A pending join request already exists for this team." });
  logRouteError(route, error);
  return response.status(500).json({ message: "Could not complete this request." });
}
async function eligibleForSlot(team, studentId) {
  return !(await findStudentTeamForSlot(studentId, team, Team));
}
async function teamMemberProfiles(teams) {
  const ids = [...new Set(teams.flatMap(members).map(String))];
  return ids.length ? Student.find({ _id: { $in: ids } }).select("fullName year branch skills").lean() : [];
}

// Search public team summaries. Matching is always performed through the shared skill keys.
router.get("/teams/open", requireAuth, readLimiter, async (request, response) => {
  if (request.user.role === "admin") return response.status(403).json({ message: "Student accounts can browse open teams." });
  const page = Math.max(1, Number.parseInt(request.query.page, 10) || 1);
  const limit = Math.min(20, Math.max(1, Number.parseInt(request.query.limit, 10) || 12));
  const query = typeof request.query.q === "string" ? request.query.q.trim().slice(0, 100) : "";
  const querySkill = typeof request.query.skill === "string" ? skillComparisonKey(request.query.skill) : "";
  if (request.query.eventId && !validId(request.query.eventId)) return response.status(400).json({ message: "Choose a valid hackathon." });
  if (request.query.problemStatementId && !validId(request.query.problemStatementId)) return response.status(400).json({ message: "Choose a valid problem statement." });
  if (request.query.problemStatementId && !request.query.eventId) return response.status(400).json({ message: "Choose a hackathon before choosing a problem statement." });
  try {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const eventFilter = { status: "approved", startDate: { $gte: today }, ...(request.query.eventId ? { _id: request.query.eventId } : {}) };
    const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (typeof request.query.city === "string" && request.query.city.trim()) eventFilter.city = new RegExp(`^${escapeRegExp(request.query.city.trim())}$`, "i");
    if (typeof request.query.state === "string" && request.query.state.trim()) eventFilter.state = new RegExp(`^${escapeRegExp(request.query.state.trim())}$`, "i");
    if (typeof request.query.mode === "string" && request.query.mode.trim()) {
      const mode = request.query.mode.trim().toLowerCase();
      if (!["online", "in-person", "hybrid"].includes(mode)) return response.status(400).json({ message: "Choose a valid event mode." });
      eventFilter.mode = mode;
    }
    const events = await Hackathon.find(eventFilter).select("name startDate endDate mode location city state country problemStatements").lean();
    if (!events.length) return response.json({ items: [], page, limit, total: 0, pages: 0, problemCounts: [], meta: { reason: "noTeams" } });
    const selectedEvent = request.query.eventId ? events[0] : null;
    if (request.query.problemStatementId && !(selectedEvent?.problemStatements || []).some((problem) => sameId(problem._id, request.query.problemStatementId))) return response.status(400).json({ message: "Choose a problem statement from this hackathon." });
    const eventMap = new Map(events.map((event) => [String(event._id), event]));
    const eventIds = events.map((event) => event._id);
    const teamFilter = { eventId: { $in: eventIds }, status: "recruiting" };
    if (request.query.problemStatementId) teamFilter.problemStatementId = request.query.problemStatementId;
    if (query) teamFilter.projectDescription = { $regex: query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    const [allEventTeams, openTeams] = await Promise.all([
      Team.find({ eventId: { $in: eventIds } }).select("_id eventId problemStatementId leaderId members status maxSize").lean(),
      Team.find(teamFilter).lean(),
    ]);
    const occupiedSlots = allEventTeams.filter((team) => members(team).some((studentId) => sameId(studentId, request.user._id)));
    const candidateTeams = openTeams.filter((team) => !studentHasTeamForSlot(request.user._id, team, occupiedSlots) && members(team).length < Number(team.maxSize || 4));
    const [profiles, pendingRequests] = await Promise.all([
      teamMemberProfiles(candidateTeams),
      candidateTeams.length ? JoinRequest.find({ studentId: request.user._id, teamId: { $in: candidateTeams.map((team) => team._id) }, status: "pending", expiresAt: { $gt: new Date() } }).select("_id teamId").lean() : [],
    ]);
    const profilesById = new Map(profiles.map((profile) => [String(profile._id), profile]));
    const pendingByTeam = new Map(pendingRequests.map((item) => [String(item.teamId), item]));
    const ownSkillKeys = new Set(normalizeSkills(request.user.skills).map(skillComparisonKey));
    const items = candidateTeams.map((team) => {
      const teamMembers = members(team).map((id) => profilesById.get(String(id))).filter(Boolean);
      const missingSkills = findMissingSkills(team, teamMembers);
      const matchedSkills = missingSkills.filter((skill) => ownSkillKeys.has(skillComparisonKey(skill)));
      const event = eventMap.get(String(team.eventId));
      const compatibility = eventCompatibility(request.user, event || {});
      const problemStatement = (event?.problemStatements || []).find((problem) => sameId(problem._id, team.problemStatementId));
      const leader = profilesById.get(String(team.leaderId));
      const memberCount = members(team).length;
      return {
        teamId: String(team._id), name: nameOf(team), projectDescription: String(team.projectDescription || "").slice(0, 220),
        event: { id: String(team.eventId), name: event?.name || "Hackathon" }, eventId: String(team.eventId), eventName: event?.name || "Hackathon",
        eventCompatibility: compatibility,
        problemStatement: problemStatement ? { id: String(problemStatement._id), title: problemStatement.title } : null,
        leaderId: String(team.leaderId), leaderName: leader?.fullName || "Team leader", memberCount, maxSize: team.maxSize,
        requiredSkills: normalizeSkills(team.requiredSkills), missingSkills,
        fit: { matchedSkills, percent: missingSkills.length ? Math.round(matchedSkills.length / missingSkills.length * 100) : 0 },
        requestStatus: pendingByTeam.has(String(team._id)) ? "pending" : "none",
        requestId: pendingByTeam.has(String(team._id)) ? String(pendingByTeam.get(String(team._id))._id) : null,
        isMember: false, myTeamForEvent: false, availability: request.user.availability || null, isStudent: true,
        eventEnded: Boolean(event?.endDate && new Date(event.endDate) < new Date()), status: "open", lookingForMembers: true,
        createdAt: team.createdAt,
      };
    }).filter((item) => (!querySkill || item.missingSkills.some((skill) => skillComparisonKey(skill) === querySkill)) && (request.query.attend !== "true" || item.eventCompatibility.status !== "cannot_travel"))
      .sort((left, right) => right.fit.percent - left.fit.percent || new Date(right.createdAt || 0) - new Date(left.createdAt || 0));
    const total = items.length;
    const problemCounts = selectedEvent ? (selectedEvent.problemStatements || []).map((problem) => ({ id: String(problem._id), title: problem.title, openTeamsCount: allEventTeams.filter((team) => sameId(team.problemStatementId, problem._id) && team.status === "recruiting" && members(team).length < Number(team.maxSize || 4)).length })) : [];
    const responseBody = { items: items.slice((page - 1) * limit, page * limit), page, limit, total, pages: Math.ceil(total / limit), problemCounts };
    if (items.length === 0) {
      const selectedSlotTeam = request.query.problemStatementId ? { eventId: request.query.eventId, problemStatementId: request.query.problemStatementId } : { eventId: request.query.eventId, problemStatementId: null };
      const selectedEventAlreadyJoined = Boolean(request.query.eventId && studentHasTeamForSlot(request.user._id, selectedSlotTeam, allEventTeams));
      const hasAnyTeams = allEventTeams.length > 0;
      const hasOpenTeams = allEventTeams.some((team) => team.status === "recruiting" && members(team).length < Number(team.maxSize || 4));
      const reason = selectedEventAlreadyJoined ? "alreadyInTeam"
        : !hasAnyTeams ? "noTeams"
          : !hasOpenTeams ? "allFull"
            : request.user.availability === "busy" ? "profileBusy"
              : "filtered";
      responseBody.meta = { reason, ...(reason === "alreadyInTeam" ? { message: "You already have a team for this hackathon." } : {}) };
    }
    return response.json(responseBody);
  } catch (error) { return sendError(response, error, "GET /api/teams/open"); }
});

router.post("/teams/:id/join-requests", requireAuth, joinLimiter, async (request, response) => {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Team not found." });
  try {
    const team = await Team.findById(request.params.id).lean();
    if (!team) return response.status(404).json({ message: "Team not found." });
    const teamMembers = members(team);
    if (team.status !== "recruiting" || teamMembers.length >= Number(team.maxSize || 4)) return response.status(400).json({ message: "This team is full or closed." });
    if (teamMembers.some((member) => sameId(member, request.user._id))) return response.status(400).json({ message: "You already belong to this team." });
    if (request.user.availability !== "available" || request.user.role === "admin") return response.status(400).json({ message: "Your account is not eligible to request a team right now." });
    if (!(await eligibleForSlot(team, request.user._id))) return response.status(400).json({ message: "You already belong to a team for this hackathon." });
    const message = cleanMessage(request.body?.message);
    const now = new Date();
    await JoinRequest.updateMany({ studentId: request.user._id, status: "pending", expiresAt: { $lte: now } }, { $set: { status: "expired", respondedAt: now } });
    if (await JoinRequest.exists({ teamId: team._id, studentId: request.user._id, status: "pending" })) return response.status(409).json({ message: "You already have a pending request for this team." });
    if (await JoinRequest.countDocuments({ studentId: request.user._id, status: "pending", expiresAt: { $gt: new Date() } }) >= 5) return response.status(400).json({ message: "You can have up to 5 pending join requests." });
    const joinRequest = await JoinRequest.create({ teamId: team._id, eventId: team.eventId, studentId: request.user._id, message, expiresAt: new Date(Date.now() + 7 * 86400000) });
    return response.status(201).json({ request: { id: String(joinRequest._id), status: joinRequest.status, message: joinRequest.message || "", createdAt: dateIso(joinRequest.createdAt), expiresAt: dateIso(joinRequest.expiresAt) } });
  } catch (error) { return sendError(response, error, "POST /api/teams/:id/join-requests"); }
});

router.get("/teams/:id/join-requests", requireAuth, readLimiter, async (request, response) => {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Team not found." });
  try {
    const team = await Team.findById(request.params.id).lean();
    if (!team) return response.status(404).json({ message: "Team not found." });
    if (!sameId(team.leaderId, request.user._id)) return response.status(403).json({ message: "Only the team leader can view join requests." });
    const now = new Date();
    await JoinRequest.updateMany({ teamId: team._id, status: "pending", expiresAt: { $lte: now } }, { $set: { status: "expired", respondedAt: now } });
    const [requests, teamProfiles, hackathon] = await Promise.all([
      JoinRequest.find({ teamId: team._id }).sort({ status: 1, createdAt: -1 }).lean(),
      teamMemberProfiles([team]),
      Hackathon.findById(team.eventId).select("problemStatements").lean(),
    ]);
    const requesterProfiles = requests.length ? await Student.find({ _id: { $in: requests.map((item) => item.studentId) } }).select("fullName year branch skills").lean() : [];
    const profileById = new Map(requesterProfiles.map((profile) => [String(profile._id), profile]));
    const missing = findMissingSkills(team, teamProfiles);
    const problem = (hackathon?.problemStatements || []).find((entry) => sameId(entry._id, team.problemStatementId));
    const problemStatement = problem ? { id: String(problem._id), title: problem.title } : null;
    const items = requests.map((item) => {
      const student = profileById.get(String(item.studentId));
      const own = new Set(normalizeSkills(student?.skills).map(skillComparisonKey));
      return { id: String(item._id), status: item.status, message: item.message || "", createdAt: dateIso(item.createdAt), expiresAt: dateIso(item.expiresAt), respondedAt: dateIso(item.respondedAt), problemStatement, student: student ? { id: String(student._id), fullName: student.fullName, year: student.year ?? null, branch: student.branch || "" } : null, matchedSkills: missing.filter((skill) => own.has(skillComparisonKey(skill))) };
    });
    items.sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending") || new Date(b.createdAt) - new Date(a.createdAt));
    return response.json({ problemStatement, items });
  } catch (error) { return sendError(response, error, "GET /api/teams/:id/join-requests"); }
});

router.get("/join-requests/mine", requireAuth, readLimiter, async (request, response) => {
  try {
    const now = new Date();
    await JoinRequest.updateMany({ studentId: request.user._id, status: "pending", expiresAt: { $lte: now } }, { $set: { status: "expired", respondedAt: now } });
    const requests = await JoinRequest.find({ studentId: request.user._id }).sort({ status: 1, createdAt: -1 }).lean();
    if (!requests.length) return response.json({ items: [] });
    const [teams, events] = await Promise.all([
      Team.find({ _id: { $in: requests.map((item) => item.teamId) } }).select("name projectName projectDescription requiredSkills members leaderId maxSize problemStatementId").lean(),
      Hackathon.find({ _id: { $in: requests.map((item) => item.eventId) } }).select("name problemStatements").lean(),
    ]);
    const leaderIds = [...new Set(teams.map((team) => String(team.leaderId)))];
    const leaders = leaderIds.length ? await Student.find({ _id: { $in: leaderIds } }).select("fullName").lean() : [];
    const teamMap = new Map(teams.map((team) => [String(team._id), team]));
    const eventMap = new Map(events.map((event) => [String(event._id), event]));
    const leaderMap = new Map(leaders.map((student) => [String(student._id), student]));
    const items = requests.map((item) => {
      const team = teamMap.get(String(item.teamId));
      const event = eventMap.get(String(item.eventId));
      const problem = (event?.problemStatements || []).find((entry) => sameId(entry._id, team?.problemStatementId));
      const leader = team && leaderMap.get(String(team.leaderId));
      return { id: String(item._id), status: item.status, message: item.message || "", createdAt: dateIso(item.createdAt), expiresAt: dateIso(item.expiresAt), respondedAt: dateIso(item.respondedAt), team: team ? { id: String(team._id), name: nameOf(team), problemStatement: problem ? { id: String(problem._id), title: problem.title } : null, leaderId: String(team.leaderId), leaderName: leader?.fullName || "Team leader" } : null, problemStatement: problem ? { id: String(problem._id), title: problem.title } : null, eventName: event?.name || "Hackathon" };
    });
    items.sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending") || new Date(b.createdAt) - new Date(a.createdAt));
    return response.json({ items });
  } catch (error) { return sendError(response, error, "GET /api/join-requests/mine"); }
});

async function respondToJoinRequest(request, response, action) {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Join request not found." });
  try {
    const joinRequest = await JoinRequest.findById(request.params.id).lean();
    if (!joinRequest) return response.status(404).json({ message: "Join request not found." });
    const team = await Team.findById(joinRequest.teamId).lean();
    if (!team) return response.status(404).json({ message: "Team not found." });
    const actorIsLeader = sameId(team.leaderId, request.user._id);
    const actorIsStudent = sameId(joinRequest.studentId, request.user._id);
    if ((action === "cancel" && !actorIsStudent) || (action !== "cancel" && !actorIsLeader)) return response.status(403).json({ message: "You cannot update this join request." });
    if (joinRequest.status !== "pending") return response.status(400).json({ message: "This join request is no longer pending." });
    const now = new Date();
    if (new Date(joinRequest.expiresAt) <= now) {
      await JoinRequest.updateOne({ _id: joinRequest._id, status: "pending" }, { $set: { status: "expired", respondedAt: now } });
      return response.status(400).json({ message: "This join request has expired." });
    }
    if (action === "decline" || action === "cancel") {
      const updated = await JoinRequest.findOneAndUpdate({ _id: joinRequest._id, status: "pending", expiresAt: { $gt: now } }, { $set: { status: action === "decline" ? "declined" : "cancelled", respondedAt: now } }, { returnDocument: "after" }).lean();
      if (!updated) return response.status(400).json({ message: "This join request is no longer pending." });
      return response.json({ request: { id: String(updated._id), status: updated.status, respondedAt: dateIso(updated.respondedAt) } });
    }
    const student = await Student.findById(joinRequest.studentId).select("_id availability role").lean();
    if (!student || student.availability !== "available" || student.role === "admin") return response.status(400).json({ message: "This student is no longer eligible to join." });
    if (!(await eligibleForSlot(team, joinRequest.studentId))) return response.status(400).json({ message: "This student already belongs to another team for this hackathon." });
    let accepted;
    const result = await joinTeam({ team, studentId: student._id, joinRequestId: joinRequest._id, finalize: async () => {
      accepted = await JoinRequest.findOneAndUpdate({ _id: joinRequest._id, status: "pending", expiresAt: { $gt: now } }, { $set: { status: "accepted", respondedAt: now } }, { returnDocument: "after" }).lean();
      return accepted;
    } });
    return response.json({ request: { id: String(accepted._id), status: "accepted", respondedAt: dateIso(accepted.respondedAt) }, teamId: String(team._id), teamFull: result.becameFull, ...(result.cleanupWarning ? { cleanupWarning: "Some other pending requests could not be cancelled." } : {}) });
  } catch (error) { return sendError(response, error, `POST /api/join-requests/:id/${action}`); }
}

router.post("/join-requests/:id/accept", requireAuth, joinLimiter, (request, response) => respondToJoinRequest(request, response, "accept"));
router.post("/join-requests/:id/decline", requireAuth, joinLimiter, (request, response) => respondToJoinRequest(request, response, "decline"));
router.post("/join-requests/:id/cancel", requireAuth, joinLimiter, (request, response) => respondToJoinRequest(request, response, "cancel"));

router.get("/join-requests/received/count", requireAuth, readLimiter, async (request, response) => {
  try {
    const teams = await Team.find({ leaderId: request.user._id }).select("_id").lean();
    const pending = teams.length ? await JoinRequest.countDocuments({ teamId: { $in: teams.map((team) => team._id) }, status: "pending", expiresAt: { $gt: new Date() } }) : 0;
    return response.json({ pending });
  } catch (error) { return sendError(response, error, "GET /api/join-requests/received/count"); }
});

router.post("/teams/:id/leave", requireAuth, joinLimiter, async (request, response) => {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Team not found." });
  try {
    const team = await Team.findById(request.params.id).lean();
    if (!team) return response.status(404).json({ message: "Team not found." });
    const updated = await leaveTeam({ team, studentId: request.user._id });
    return response.json({ message: "You left the team.", teamId: String(updated._id), memberCount: members(updated).length, status: updated.status });
  } catch (error) { return sendError(response, error, "POST /api/teams/:id/leave"); }
});

router.post("/teams/:id/members/:studentId/remove", requireAuth, joinLimiter, async (request, response) => {
  if (!validId(request.params.id) || !validId(request.params.studentId)) return response.status(404).json({ message: "Team or student not found." });
  try {
    const team = await Team.findById(request.params.id).lean();
    if (!team) return response.status(404).json({ message: "Team not found." });
    if (!sameId(team.leaderId, request.user._id)) return response.status(403).json({ message: "Only the team leader can remove members." });
    if (sameId(team.leaderId, request.params.studentId)) return response.status(400).json({ message: "The team leader cannot be removed." });
    if (!members(team).some((member) => sameId(member, request.params.studentId))) return response.status(404).json({ message: "This student is not a team member." });
    const updated = await leaveTeam({ team, studentId: request.params.studentId });
    return response.json({ message: "Team member removed.", teamId: String(updated._id), memberCount: members(updated).length, status: updated.status });
  } catch (error) { return sendError(response, error, "POST /api/teams/:id/members/:studentId/remove"); }
});

router.post("/teams/:id/close", requireAuth, joinLimiter, async (request, response) => {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Team not found." });
  try {
    const team = await Team.findById(request.params.id);
    if (!team) return response.status(404).json({ message: "Team not found." });
    if (!sameId(team.leaderId, request.user._id)) return response.status(403).json({ message: "Only the team leader can close this team." });
    team.status = "closed"; team.lookingForMembers = false; await team.save();
    const now = new Date();
    await Promise.all([
      Invitation.updateMany({ teamId: team._id, status: "pending" }, { $set: { status: "cancelled", respondedAt: now } }),
      JoinRequest.updateMany({ teamId: team._id, status: "pending" }, { $set: { status: "cancelled", respondedAt: now } }),
    ]);
    return response.json({ message: "Team closed.", status: "closed" });
  } catch (error) { return sendError(response, error, "POST /api/teams/:id/close"); }
});

router.post("/teams/:id/reopen", requireAuth, joinLimiter, async (request, response) => {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Team not found." });
  try {
    const team = await Team.findById(request.params.id);
    if (!team) return response.status(404).json({ message: "Team not found." });
    if (!sameId(team.leaderId, request.user._id)) return response.status(403).json({ message: "Only the team leader can reopen this team." });
    if (members(team).length >= Number(team.maxSize || 4)) return response.status(400).json({ message: "A full team cannot be reopened." });
    team.status = "recruiting"; team.lookingForMembers = true; await team.save();
    return response.json({ message: "Team reopened for members.", status: "open" });
  } catch (error) { return sendError(response, error, "POST /api/teams/:id/reopen"); }
});

export default router;
