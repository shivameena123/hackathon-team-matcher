import Team from "../models/Team.js";
import Invitation from "../models/Invitation.js";
import JoinRequest from "../models/JoinRequest.js";
import Task from "../models/Task.js";
import { membersForMatching } from "./matchingService.js";
import { logRouteError } from "../utils/routeErrors.js";
import { sameSlotTeams, studentHasTeamForSlot } from "./teamSlots.js";

const sameId = (a, b) => String(a?._id ?? a) === String(b?._id ?? b);
const httpError = (message, status = 400) => Object.assign(new Error(message), { status });

async function undoMemberAddition(teamModel, teamId, studentId) {
  await teamModel.updateOne({ _id: teamId }, { $pull: { members: studentId } });
  await teamModel.updateOne({ _id: teamId, status: "full", $expr: { $lt: [{ $size: { $ifNull: ["$members", []] } }, "$maxSize"] } }, { $set: { status: "recruiting", lookingForMembers: true } });
}

/** Atomically adds one student, then finalizes the triggering request and cleans up other pending asks. */
export async function joinTeam({ team, studentId, invitationId, joinRequestId, finalize = async () => true, models = {} }) {
  const teamModel = models.Team || Team;
  const invitationModel = models.Invitation || Invitation;
  const joinRequestModel = models.JoinRequest || JoinRequest;
  if (!team || team.status !== "recruiting" || membersForMatching(team).length >= Number(team.maxSize || 4)) throw httpError("This team is full or closed.");
  if (membersForMatching(team).some((member) => sameId(member, studentId))) throw httpError("The student is already a member of this team.");
  const slotTeams = await teamModel.find({ eventId: team.eventId }).select("_id eventId problemStatementId leaderId members").lean();
  if (studentHasTeamForSlot(studentId, team, slotTeams)) throw httpError("The student already belongs to a team for this hackathon.");
  const joined = await teamModel.findOneAndUpdate(
    { _id: team._id, status: "recruiting", members: { $ne: studentId }, $expr: { $lt: [{ $size: { $setUnion: [{ $ifNull: ["$members", []] }, ["$leaderId"]] } }, "$maxSize"] } },
    { $addToSet: { members: { $each: [team.leaderId, studentId] } } },
    { returnDocument: "after" },
  ).lean();
  if (!joined) throw httpError("This team is full or the student is already a member.");

  let finalized;
  try { finalized = await finalize(joined); }
  catch (error) {
    try { await undoMemberAddition(teamModel, team._id, studentId); } catch (rollbackError) { logRouteError("teamMembership.rollback", rollbackError); }
    throw error;
  }
  if (!finalized) {
    await undoMemberAddition(teamModel, team._id, studentId);
    throw httpError("This request is no longer pending.");
  }

  const becameFull = membersForMatching(joined).length >= Number(joined.maxSize || 4);
  const now = new Date();
  let cleanupWarning = false;
  if (becameFull) {
    try {
      await teamModel.updateOne({ _id: team._id, status: "recruiting", $expr: { $gte: [{ $size: { $ifNull: ["$members", []] } }, "$maxSize"] } }, { $set: { status: "full", lookingForMembers: false } });
    } catch (error) { cleanupWarning = true; logRouteError("teamMembership.setFull", error); }
  }
  const relatedTeamIds = sameSlotTeams(team, slotTeams).map((slotTeam) => slotTeam._id);
  const studentFilters = { studentId, eventId: team.eventId, teamId: { $in: relatedTeamIds }, status: "pending" };
  const inviteFilters = { invitedStudentId: studentId, eventId: team.eventId, teamId: { $in: relatedTeamIds }, status: "pending" };
  if (joinRequestId) studentFilters._id = { $ne: joinRequestId };
  if (invitationId) inviteFilters._id = { $ne: invitationId };
  const teamRequestFilter = { teamId: team._id, status: "pending" };
  const teamInviteFilter = { teamId: team._id, status: "pending" };
  if (joinRequestId) teamRequestFilter._id = { $ne: joinRequestId };
  if (invitationId) teamInviteFilter._id = { $ne: invitationId };
  try {
    await Promise.all([
      invitationModel.updateMany(inviteFilters, { $set: { status: "cancelled", respondedAt: now } }),
      joinRequestModel.updateMany(studentFilters, { $set: { status: "cancelled", respondedAt: now } }),
      ...(becameFull ? [
        invitationModel.updateMany(teamInviteFilter, { $set: { status: "cancelled", respondedAt: now } }),
        joinRequestModel.updateMany(teamRequestFilter, { $set: { status: "cancelled", respondedAt: now } }),
      ] : []),
    ]);
  } catch (error) { cleanupWarning = true; logRouteError("teamMembership.cancelPending", error); }

  return { team: joined, becameFull, cleanupWarning };
}

/** Removes a non-leader member, reopening a previously full team once it has room. */
export async function leaveTeam({ team, studentId, models = {} }) {
  const teamModel = models.Team || Team;
  const taskModel = models.Task || Task;
  if (!team) throw httpError("Team not found.", 404);
  if (sameId(team.leaderId, studentId)) throw httpError("Leaders cannot leave. Close the team instead.");
  if (!Array.isArray(team.members) || !team.members.some((member) => sameId(member, studentId))) throw httpError("You are not a member of this team.", 403);
  const wasFull = team.status === "full" || membersForMatching(team).length >= Number(team.maxSize || 4);
  const updated = await teamModel.findOneAndUpdate({ _id: team._id, members: studentId, leaderId: { $ne: studentId } }, { $pull: { members: studentId } }, { returnDocument: "after" }).lean();
  if (!updated) throw httpError("You are not a member of this team.", 403);
  try { await taskModel.updateMany({ teamId: team._id, assigneeId: studentId }, { $set: { assigneeId: null } }); }
  catch (error) { logRouteError("teamMembership.unassignTasks", error); throw httpError("You left the team, but your assigned tasks could not be unassigned. Please contact the team leader.", 500); }
  if (wasFull && membersForMatching(updated).length < Number(updated.maxSize || 4)) {
    await teamModel.updateOne({ _id: updated._id, status: { $in: ["full", "recruiting"] }, $expr: { $lt: [{ $size: { $ifNull: ["$members", []] } }, "$maxSize"] } }, { $set: { status: "recruiting", lookingForMembers: true } });
    updated.status = "recruiting";
    updated.lookingForMembers = true;
  }
  return updated;
}

export function membershipErrorResponse(response, error) {
  if (error?.status) return response.status(error.status).json({ message: error.message });
  if (error?.code === 11000) return response.status(409).json({ message: "This student already belongs to a team for this hackathon problem." });
  return response.status(500).json({ message: "Could not update team membership." });
}
