import { Router } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import Invitation from "../models/Invitation.js";
import Team from "../models/Team.js";
import Student from "../models/Student.js";
import Hackathon from "../models/Hackathon.js";
import { requireAuth } from "../middleware/auth.js";
import { collectTakenStudentIds, findMissingSkills, membersForMatching } from "../services/matchingService.js";
import { normalizeSkills, skillComparisonKey } from "../utils/skills.js";

const router = Router();
const idPattern = /^[a-f\d]{24}$/i;
const validId = (value) => idPattern.test(String(value || ""));
const sameId = (a, b) => String(a?._id ?? a) === String(b?._id ?? b);
const memberIds = (team) => membersForMatching(team);
const inviteLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: "draft-8", legacyHeaders: false, keyGenerator: (request) => request.user?._id ? String(request.user._id) : ipKeyGenerator(request.ip), message: { message: "Too many invitations. Please try again in 15 minutes." } });
const readLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: "draft-8", legacyHeaders: false, message: { message: "Too many invitation requests. Please try again later." } });
const asDate = (value) => value ? new Date(value).toISOString() : null;
const teamName = (team) => team?.name || team?.projectName || "Hackathon team";
const safeInvitation = (invite, student) => ({ id: String(invite._id), status: invite.status, createdAt: asDate(invite.createdAt), expiresAt: asDate(invite.expiresAt), respondedAt: asDate(invite.respondedAt), student: student ? { id: String(student._id), fullName: student.fullName, year: student.year ?? null, branch: student.branch || "" } : null });

async function currentEligibility(team, studentId) {
  const teams = await Team.find({ eventId: team.eventId }).select("leaderId members").lean();
  return !collectTakenStudentIds(teams).includes(String(studentId));
}

router.post("/teams/:id/invitations", requireAuth, inviteLimiter, async (request, response) => {
  const { id } = request.params;
  const studentId = request.body?.studentId;
  if (!validId(id) || !validId(studentId)) return response.status(404).json({ message: "Team or student not found." });
  try {
    const team = await Team.findById(id).lean();
    if (!team) return response.status(404).json({ message: "Team not found." });
    if (!sameId(team.leaderId, request.user._id)) return response.status(403).json({ message: "Only the team leader can send invitations." });
    if (team.status !== "recruiting" || memberIds(team).length >= Number(team.maxSize || 4)) return response.status(400).json({ message: "This team is full or closed." });
    const student = await Student.findById(studentId).select("fullName year branch availability role").lean();
    if (!student || sameId(student._id, team.leaderId) || memberIds(team).some((member) => sameId(member, studentId)) || student.availability !== "available" || student.role === "admin" || !(await currentEligibility(team, studentId))) {
      return response.status(404).json({ message: "This student is no longer available." });
    }
    const duplicate = await Invitation.exists({ teamId: team._id, invitedStudentId: studentId, status: "pending" });
    if (duplicate) return response.status(409).json({ message: "A pending invitation already exists for this student." });
    if (await Invitation.countDocuments({ teamId: team._id, status: "pending" }) >= 10) return response.status(400).json({ message: "This team already has 10 pending invitations." });
    let message;
    if (request.body?.message !== undefined) {
      if (typeof request.body.message !== "string") return response.status(400).json({ message: "Invitation message must be plain text." });
      message = request.body.message.replace(/<[^>]*>/g, "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
      if (message.length > 300) return response.status(400).json({ message: "Invitation messages can be at most 300 characters." });
    }
    const invitation = await Invitation.create({ teamId: team._id, eventId: team.eventId, invitedStudentId: student._id, invitedById: request.user._id, message, status: "pending", expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) });
    return response.status(201).json({ invitation: { ...safeInvitation(invitation, student), message: invitation.message || "", team: { id: String(team._id), name: teamName(team) } } });
  } catch (error) {
    if (error?.code === 11000) return response.status(409).json({ message: "A pending invitation already exists for this student." });
    return response.status(500).json({ message: "Could not send this invitation." });
  }
});

router.get("/teams/:id/invitations", requireAuth, readLimiter, async (request, response) => {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Team not found." });
  try {
    const team = await Team.findById(request.params.id).lean();
    if (!team) return response.status(404).json({ message: "Team not found." });
    if (!sameId(team.leaderId, request.user._id)) return response.status(403).json({ message: "Only the team leader can view sent invitations." });
    const invitations = await Invitation.find({ teamId: team._id }).sort({ createdAt: -1 }).lean();
    const ids = invitations.map((invite) => invite.invitedStudentId);
    const students = await Student.find({ _id: { $in: ids } }).select("fullName year branch").lean();
    return response.json({ items: invitations.map((invite) => safeInvitation(invite, students.find((student) => sameId(student._id, invite.invitedStudentId)))) });
  } catch { return response.status(500).json({ message: "Could not load sent invitations." }); }
});

router.get("/invitations/received/count", requireAuth, readLimiter, async (request, response) => {
  try {
    const pending = await Invitation.countDocuments({ invitedStudentId: request.user._id, status: "pending", expiresAt: { $gt: new Date() } });
    return response.json({ pending });
  } catch { return response.status(500).json({ message: "Could not load your invitation count." }); }
});

router.get("/invitations/received", requireAuth, readLimiter, async (request, response) => {
  try {
    const now = new Date();
    await Invitation.updateMany({ invitedStudentId: request.user._id, status: "pending", expiresAt: { $lte: now } }, { $set: { status: "expired", respondedAt: now } });
    const invitations = await Invitation.find({ invitedStudentId: request.user._id }).sort({ status: 1, createdAt: -1 }).lean();
    if (!invitations.length) return response.json({ items: [] });
    const teamIds = [...new Set(invitations.map((invite) => String(invite.teamId)))];
    const eventIds = [...new Set(invitations.map((invite) => String(invite.eventId)))];
    const invitedByIds = [...new Set(invitations.map((invite) => String(invite.invitedById)))];
    const [teams, events, leaders] = await Promise.all([
      Team.find({ _id: { $in: teamIds } }).lean(),
      Hackathon.find({ _id: { $in: eventIds } }).select("name").lean(),
      Student.find({ _id: { $in: invitedByIds } }).select("fullName").lean(),
    ]);
    const teamMemberIds = [...new Set(teams.flatMap(memberIds).map(String))];
    const teamMembers = await Student.find({ _id: { $in: teamMemberIds } }).select("skills").lean();
    const membersByTeam = new Map(teams.map((team) => [String(team._id), teamMemberIdsFor(team, teamMembers)]));
    const eventsById = new Map(events.map((event) => [String(event._id), event]));
    const leadersById = new Map(leaders.map((student) => [String(student._id), student]));
    const teamsById = new Map(teams.map((team) => [String(team._id), team]));
    const items = invitations.map((invite) => {
      const team = teamsById.get(String(invite.teamId));
      const event = eventsById.get(String(invite.eventId));
      const leader = leadersById.get(String(invite.invitedById));
      const missingSkills = team ? findMissingSkills(team, membersByTeam.get(String(team._id)) || []) : [];
      const ownSkills = new Set(normalizeSkills(request.user.skills).map(skillComparisonKey));
      return {
        id: String(invite._id), status: invite.status, message: invite.message || "", createdAt: asDate(invite.createdAt), expiresAt: asDate(invite.expiresAt), respondedAt: asDate(invite.respondedAt),
        team: team ? { id: String(team._id), name: teamName(team), projectDescription: String(team.projectDescription || "").slice(0, 180), requiredSkills: normalizeSkills(team.requiredSkills), memberCount: memberIds(team).length, maxSize: team.maxSize } : null,
        eventName: event?.name || "Hackathon", leaderName: leader?.fullName || "Team leader", matchedSkills: missingSkills.filter((skill) => ownSkills.has(skillComparisonKey(skill))),
      };
    });
    items.sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending") || new Date(b.createdAt) - new Date(a.createdAt));
    return response.json({ items });
  } catch { return response.status(500).json({ message: "Could not load your invitations." }); }
});

function teamMemberIdsFor(team, students) {
  const byId = new Map(students.map((student) => [String(student._id), student]));
  return memberIds(team).map((id) => byId.get(String(id))).filter(Boolean);
}

async function respondToInvitation(request, response, action) {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Invitation not found." });
  try {
    const invitation = await Invitation.findById(request.params.id).lean();
    if (!invitation) return response.status(404).json({ message: "Invitation not found." });
    const isInvitee = sameId(invitation.invitedStudentId, request.user._id);
    const isLeader = sameId(invitation.invitedById, request.user._id);
    if ((action === "cancel" && !isLeader) || (action !== "cancel" && !isInvitee)) return response.status(403).json({ message: "You cannot respond to this invitation." });
    if (invitation.status !== "pending") return response.status(400).json({ message: "This invitation is no longer pending." });
    const now = new Date();
    if (new Date(invitation.expiresAt) <= now) {
      await Invitation.updateOne({ _id: invitation._id, status: "pending" }, { $set: { status: "expired", respondedAt: now } });
      return response.status(400).json({ message: "This invitation has expired." });
    }
    if (action === "cancel" || action === "decline") {
      const updated = await Invitation.findOneAndUpdate({ _id: invitation._id, status: "pending", expiresAt: { $gt: now } }, { $set: { status: action === "cancel" ? "cancelled" : "declined", respondedAt: now } }, { new: true }).lean();
      if (!updated) return response.status(400).json({ message: "This invitation is no longer pending." });
      return response.json({ invitation: { id: String(updated._id), status: updated.status, respondedAt: asDate(updated.respondedAt) } });
    }

    const team = await Team.findById(invitation.teamId).lean();
    if (!team || team.status !== "recruiting" || memberIds(team).length >= Number(team.maxSize || 4)) return response.status(400).json({ message: "This team is full or closed." });
    if (!(await currentEligibility(team, invitation.invitedStudentId))) return response.status(400).json({ message: "You are already in another team for this event." });
    const student = await Student.findById(invitation.invitedStudentId).select("_id").lean();
    if (!student) return response.status(400).json({ message: "This student account is no longer available." });
    // The capacity test and member addition happen in one MongoDB update. Keep this as a
    // classic update document (not an aggregation pipeline) for compatibility with local MongoDB.
    const joined = await Team.findOneAndUpdate(
      { _id: team._id, status: "recruiting", members: { $ne: student._id }, $expr: { $lt: [{ $size: { $setUnion: [{ $ifNull: ["$members", []] }, ["$leaderId"]] } }, "$maxSize"] } },
      { $addToSet: { members: { $each: [team.leaderId, student._id] } } },
      { new: true },
    ).lean();
    if (!joined) return response.status(400).json({ message: "This team is full or closed." });
    let accepted;
    try {
      accepted = await Invitation.findOneAndUpdate({ _id: invitation._id, status: "pending", expiresAt: { $gt: now } }, { $set: { status: "accepted", respondedAt: now } }, { new: true }).lean();
    } catch (error) {
      await Team.updateOne({ _id: team._id }, { $pull: { members: student._id } }).catch(() => {});
      await Team.updateOne({ _id: team._id, status: "full", $expr: { $lt: [{ $size: { $ifNull: ["$members", []] } }, "$maxSize"] } }, { $set: { status: "recruiting", lookingForMembers: true } }).catch(() => {});
      if (error?.code === 11000) return response.status(400).json({ message: "You are already in another team for this event." });
      throw error;
    }
    if (!accepted) {
      await Team.updateOne({ _id: team._id }, { $pull: { members: student._id } });
      await Team.updateOne({ _id: team._id, status: "full", $expr: { $lt: [{ $size: { $ifNull: ["$members", []] } }, "$maxSize"] } }, { $set: { status: "recruiting", lookingForMembers: true } });
      return response.status(400).json({ message: "This invitation is no longer pending." });
    }
    const becameFull = memberIds(joined).length >= Number(joined.maxSize);
    let cleanupWarning = false;
    if (becameFull) {
      try {
        await Team.updateOne({ _id: team._id, status: "recruiting", $expr: { $gte: [{ $size: { $ifNull: ["$members", []] } }, "$maxSize"] } }, { $set: { status: "full", lookingForMembers: false } });
      } catch { cleanupWarning = true; }
    }
    try {
      await Invitation.updateMany({ _id: { $ne: invitation._id }, invitedStudentId: student._id, eventId: invitation.eventId, status: "pending" }, { $set: { status: "cancelled", respondedAt: now } });
      if (becameFull) await Invitation.updateMany({ _id: { $ne: invitation._id }, teamId: team._id, status: "pending" }, { $set: { status: "cancelled", respondedAt: now } });
    } catch { cleanupWarning = true; }
    return response.json({ invitation: { id: String(accepted._id), status: "accepted", respondedAt: asDate(accepted.respondedAt) }, teamId: String(team._id), teamFull: becameFull, ...(cleanupWarning ? { cleanupWarning: "Some other pending invitations could not be cancelled." } : {}) });
  } catch (error) { return response.status(500).json({ message: error?.code === 11000 ? "You are already in another team for this event." : "Could not update this invitation." }); }
}

router.post("/invitations/:id/accept", requireAuth, readLimiter, (request, response) => respondToInvitation(request, response, "accept"));
router.post("/invitations/:id/decline", requireAuth, readLimiter, (request, response) => respondToInvitation(request, response, "decline"));
router.post("/invitations/:id/cancel", requireAuth, readLimiter, (request, response) => respondToInvitation(request, response, "cancel"));

export default router;
