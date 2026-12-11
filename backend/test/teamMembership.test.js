import test from "node:test";
import assert from "node:assert/strict";
import { joinTeam, leaveTeam } from "../src/services/teamMembership.js";

const leaderId = "64c000000000000000000001";
const firstStudentId = "64c000000000000000000002";
const secondStudentId = "64c000000000000000000003";
const otherTeamId = "66c000000000000000000002";
const siblingLeaderId = "64c000000000000000000004";
const eventId = "65c000000000000000000001";

function createMemoryModels({ maxSize = 2 } = {}) {
  const team = { _id: "66c000000000000000000001", eventId, leaderId, members: [leaderId], maxSize, status: "recruiting", lookingForMembers: true };
  const siblingTeam = { _id: otherTeamId, eventId, problemStatementId: null, leaderId: siblingLeaderId, members: [siblingLeaderId] };
  const assignedTasks = [
    { teamId: team._id, assigneeId: firstStudentId, status: "doing" },
    { teamId: team._id, assigneeId: firstStudentId, status: "todo" },
    { teamId: team._id, assigneeId: secondStudentId, status: "doing" },
  ];
  const invitations = [
    { _id: "invite-a", teamId: otherTeamId, eventId, invitedStudentId: firstStudentId, status: "pending" },
    { _id: "invite-b", teamId: team._id, eventId, invitedStudentId: secondStudentId, status: "pending" },
  ];
  const requests = [
    { _id: "request-a", teamId: otherTeamId, eventId, studentId: firstStudentId, status: "pending" },
    { _id: "request-b", teamId: team._id, eventId, studentId: secondStudentId, status: "pending" },
  ];
  const Team = {
    find: () => ({ select() { return this; }, lean: async () => [team, siblingTeam] }),
    findOneAndUpdate: (filter) => ({ lean: async () => {
      // Synchronous check + mutation models MongoDB's single-document atomic update.
      if (filter.status && team.status !== filter.status) return null;
      if (filter.members?.$ne && team.members.some((id) => id === filter.members.$ne)) return null;
      if (typeof filter.members === "string") {
        if (!team.members.includes(filter.members) || team.leaderId === filter.members) return null;
        team.members = team.members.filter((id) => id !== filter.members);
        return structuredClone(team);
      }
      if (filter.members && !filter.members.$ne) {
        team.members = team.members.filter((id) => id !== filter.members.$in?.[0]);
        return structuredClone(team);
      }
      if (team.members.length >= team.maxSize) return null;
      team.members = [...new Set([...team.members, team.leaderId, filter.members.$ne])];
      return structuredClone(team);
    } }),
    updateOne: async (_filter, update) => {
      if (update.$set) Object.assign(team, update.$set);
      if (update.$pull) team.members = team.members.filter((id) => id !== update.$pull.members);
      return { modifiedCount: 1 };
    },
  };
  const updateMany = (records, field) => async (filter, update) => {
    let modifiedCount = 0;
    for (const item of records) {
      if (item.status !== filter.status) continue;
      if (filter.eventId && item.eventId !== filter.eventId) continue;
      if (filter.teamId?.$in && !filter.teamId.$in.includes(item.teamId)) continue;
      if (filter.teamId && typeof filter.teamId !== "object" && item.teamId !== filter.teamId) continue;
      if (filter[field] && item[field] !== filter[field]) continue;
      if (filter._id?.$ne && item._id === filter._id.$ne) continue;
      Object.assign(item, update.$set); modifiedCount += 1;
    }
    return { modifiedCount };
  };
  return {
    team, siblingTeam, invitations, requests, assignedTasks,
    models: {
      Team,
      Invitation: { updateMany: updateMany(invitations, "invitedStudentId") },
      JoinRequest: { updateMany: updateMany(requests, "studentId") },
      Task: { updateMany: async (filter, update) => {
        let modifiedCount = 0;
        for (const task of assignedTasks) if (task.teamId === filter.teamId && task.assigneeId === filter.assigneeId) { Object.assign(task, update.$set); modifiedCount += 1; }
        return { modifiedCount };
      } },
    },
  };
}

test("shared join logic permits only one of two students competing for the last spot", async () => {
  const memory = createMemoryModels();
  const outcomes = await Promise.allSettled([
    joinTeam({ team: memory.team, studentId: firstStudentId, models: memory.models }),
    joinTeam({ team: memory.team, studentId: secondStudentId, models: memory.models }),
  ]);
  assert.equal(outcomes.filter((item) => item.status === "fulfilled").length, 1);
  assert.equal(memory.team.members.length, 2);
  assert.equal(memory.team.status, "full");
  assert.equal(memory.team.lookingForMembers, false);
  assert.equal(memory.invitations.filter((item) => item.teamId === otherTeamId && item.status === "cancelled").length, 1);
  assert.equal(memory.requests.filter((item) => item.teamId === otherTeamId && item.status === "cancelled").length, 1);
  assert.equal(memory.invitations.find((item) => item.teamId === memory.team._id).status, "cancelled");
  assert.equal(memory.requests.find((item) => item.teamId === memory.team._id).status, "cancelled");
});

test("shared join logic rejects duplicates and a full team", async () => {
  const memory = createMemoryModels({ maxSize: 3 });
  memory.team.members.push(firstStudentId);
  await assert.rejects(joinTeam({ team: memory.team, studentId: firstStudentId, models: memory.models }), /already a member/);
  memory.team.maxSize = 2;
  memory.team.members.push(secondStudentId);
  await assert.rejects(joinTeam({ team: memory.team, studentId: "64c000000000000000000004", models: memory.models }), /full or closed/);
});

test("a join finalization failure rolls back the added member", async () => {
  const memory = createMemoryModels();
  await assert.rejects(joinTeam({ team: memory.team, studentId: firstStudentId, models: memory.models, finalize: async () => false }), /no longer pending/);
  assert.deepEqual(memory.team.members, [leaderId]);
});

test("joining a team cancels outstanding requests and invitations for the same hackathon", async () => {
  const memory = createMemoryModels({ maxSize: 2 });
  memory.team.problemStatementId = "problem-a";
  const otherProblemInvite = { _id: "invite-other-problem", teamId: otherTeamId, eventId, invitedStudentId: firstStudentId, status: "pending" };
  const otherProblemRequest = { _id: "request-other-problem", teamId: otherTeamId, eventId, studentId: firstStudentId, status: "pending" };
  memory.invitations.push(otherProblemInvite);
  memory.requests.push(otherProblemRequest);
  memory.siblingTeam.problemStatementId = "problem-b";
  await joinTeam({ team: memory.team, studentId: firstStudentId, models: memory.models });
  assert.equal(otherProblemInvite.status, "cancelled");
  assert.equal(otherProblemRequest.status, "cancelled");
});

test("a full team reopens after a member leaves; its leader cannot leave", async () => {
  const memory = createMemoryModels();
  memory.team.members.push(firstStudentId); memory.team.status = "full"; memory.team.lookingForMembers = false;
  const updated = await leaveTeam({ team: memory.team, studentId: firstStudentId, models: memory.models });
  assert.equal(updated.status, "recruiting");
  assert.equal(updated.lookingForMembers, true);
  assert.deepEqual(memory.assignedTasks.map(({ assigneeId, status }) => [assigneeId, status]), [[null, "doing"], [null, "todo"], [secondStudentId, "doing"]]);
  await assert.rejects(leaveTeam({ team: updated, studentId: leaderId, models: memory.models }), /Leaders cannot leave\. Close the team instead\./);
});
