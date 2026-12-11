import test from "node:test";
import assert from "node:assert/strict";
import { findStudentTeamForSlot, membersInTeam, problemStatementValidationError, sameSlotKey, sameSlotTeams, slotKeyOf, studentHasTeamForSlot } from "../src/services/teamSlots.js";

const studentId = "64c000000000000000000001";
const eventId = "65c000000000000000000001";
const problemA = "65c000000000000000000011";
const problemB = "65c000000000000000000012";

test("a student's membership is limited to one team per event, regardless of problem statement", () => {
  const target = { eventId, problemStatementId: problemA };
  const teams = [
    { _id: "team-a", eventId, problemStatementId: problemA, leaderId: studentId, members: [] },
    { _id: "team-b", eventId, problemStatementId: problemB, leaderId: "another", members: [studentId] },
    { _id: "team-other-event", eventId: "another-event", problemStatementId: problemA, leaderId: "third", members: [studentId] },
  ];
  assert.deepEqual(slotKeyOf(target), { eventId, problemStatementId: problemA });
  assert.equal(sameSlotKey(target, teams[0]), true);
  assert.equal(sameSlotKey(target, teams[1]), true);
  assert.deepEqual(sameSlotTeams(target, teams).map((team) => team._id), ["team-a", "team-b"]);
  assert.equal(studentHasTeamForSlot(studentId, target, teams), true, "the leader counts as a member even if members is empty");
  assert.deepEqual(membersInTeam(teams[0]), [studentId]);
  assert.equal(studentHasTeamForSlot(studentId, target, [teams[1], teams[2]]), true);
});

test("event lookup queries one hackathon and finds an existing team membership", async () => {
  let queryUsed;
  const model = { find(filter) { queryUsed = filter; return { select() { return this; }, lean: async () => [
    { _id: "team-a", eventId, problemStatementId: problemA, leaderId: studentId, members: [] },
    { _id: "team-b", eventId, problemStatementId: problemB, leaderId: "another", members: [studentId] },
  ] }; } };
  const found = await findStudentTeamForSlot(studentId, { eventId, problemStatementId: problemA }, model);
  assert.deepEqual(queryUsed, { eventId });
  assert.equal(found._id, "team-a");
});

test("problem selection is required only when the event defines problems", () => {
  const event = { problemStatements: [{ _id: problemA }] };
  assert.match(problemStatementValidationError(event, null), /Choose a problem/);
  assert.match(problemStatementValidationError(event, problemB), /from this hackathon/);
  assert.equal(problemStatementValidationError(event, problemA), "");
  assert.equal(problemStatementValidationError({ problemStatements: [] }, null), "");
  assert.match(problemStatementValidationError({ problemStatements: [] }, problemA), /no problem statements/);
});
