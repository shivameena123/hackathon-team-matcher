import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import Invitation from "../src/models/Invitation.js";
import JoinRequest from "../src/models/JoinRequest.js";
import Team from "../src/models/Team.js";
import Student from "../src/models/Student.js";
import Hackathon from "../src/models/Hackathon.js";
import invitationRoutes from "../src/routes/invitationRoutes.js";

process.env.JWT_SECRET = "invitation-route-tests-secret-with-at-least-32-characters";
const leaderId = "64c000000000000000000201";
const inviteeId = "64c000000000000000000202";
const inviteeTwoId = "64c000000000000000000203";
const outsiderId = "64c000000000000000000204";
const registeredOutsiderId = "64c000000000000000000299";
const adminId = "64c000000000000000000205";
const busyId = "64c000000000000000000206";
const eventId = "65c000000000000000000201";
const teamId = "66c000000000000000000201";
const otherTeamId = "66c000000000000000000202";
const students = [
  { _id: leaderId, fullName: "Leader Person", email: "leader@private.test", role: "student", availability: "available", skills: ["React"] },
  { _id: inviteeId, fullName: "Invitee Person", email: "invitee@private.test", role: "student", availability: "available", year: 2, branch: "Computer Science", skills: ["NodeJS"], interests: [] },
  { _id: inviteeTwoId, fullName: "Second Person", email: "second@private.test", role: "student", availability: "available", skills: ["MongoDB"] },
  { _id: outsiderId, fullName: "Outsider Person", email: "outsider@private.test", role: "student", availability: "available", skills: [] },
  { _id: adminId, fullName: "Admin Person", email: "admin@private.test", role: "admin", availability: "available", skills: [] },
  { _id: busyId, fullName: "Busy Person", role: "student", availability: "busy", skills: [] },
];
const event = { _id: eventId, name: "Demo Hackathon" };
let team, otherTeam, invites, originals, url;
const app = express(); app.use(express.json()); app.use("/api", invitationRoutes);
const server = app.listen(0);
const clone = (value) => value == null ? value : structuredClone(value);
function query(value) { return { select() { return this; }, lean() { return Promise.resolve(clone(value)); }, sort() { return this; }, then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); } }; }
const token = (id) => jwt.sign({ sub: id }, process.env.JWT_SECRET);
async function request(path, { id = leaderId, method = "GET", body, auth = true } = {}) {
  return fetch(`${url}${path}`, { method, headers: { ...(auth ? { authorization: `Bearer ${token(id)}` } : {}), ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
}

before(() => {
  url = `http://127.0.0.1:${server.address().port}`;
  originals = {
    studentFindById: Student.findById, studentFind: Student.find,
    teamFindById: Team.findById, teamFind: Team.find, teamFindOneAndUpdate: Team.findOneAndUpdate, teamUpdateOne: Team.updateOne,
    hackathonFind: Hackathon.find,
    invitationExists: Invitation.exists, invitationCountDocuments: Invitation.countDocuments, invitationCreate: Invitation.create,
    invitationFind: Invitation.find, invitationFindById: Invitation.findById, invitationFindOneAndUpdate: Invitation.findOneAndUpdate,
    invitationUpdateMany: Invitation.updateMany, invitationUpdateOne: Invitation.updateOne,
    joinRequestUpdateMany: JoinRequest.updateMany,
  };
  Student.findById = (id) => query(students.find((student) => String(student._id) === String(id)) || null);
  Student.find = (filter) => query(students.filter((student) => filter._id?.$in?.some((id) => String(id) === String(student._id))));
  Team.findById = (id) => query(String(id) === teamId ? team : String(id) === otherTeamId ? otherTeam : null);
  Team.find = (filter) => query([team, otherTeam].filter((item) => item && (!filter.eventId || String(item.eventId) === String(filter.eventId))));
  Team.findOneAndUpdate = (filter) => {
    if (String(filter._id) !== teamId || team.status !== "recruiting" || team.members.some((member) => String(member) === String(filter.members.$ne)) || team.members.length >= team.maxSize) return query(null);
    const studentId = filter.members.$ne;
    team.members = [...new Set([...team.members, team.leaderId, studentId])];
    if (team.members.length >= team.maxSize) { team.status = "full"; team.lookingForMembers = false; }
    return query(team);
  };
  Team.updateOne = async (filter, update) => {
    if (update.$pull) team.members = team.members.filter((id) => String(id) !== String(update.$pull.members));
    if (update.$set && team.status === filter.status && team.members.length < team.maxSize) Object.assign(team, update.$set);
    return { modifiedCount: 1 };
  };
  Hackathon.find = () => query([event]);
  Invitation.exists = async (filter) => invites.some((item) => String(item.teamId) === String(filter.teamId) && String(item.invitedStudentId) === String(filter.invitedStudentId) && item.status === filter.status) || null;
  Invitation.countDocuments = async (filter) => invites.filter((item) => (!filter.teamId || String(item.teamId) === String(filter.teamId)) && item.status === filter.status && (!filter.invitedStudentId || String(item.invitedStudentId) === String(filter.invitedStudentId)) && (!filter.expiresAt || item.expiresAt > filter.expiresAt.$gt)).length;
  Invitation.create = async (data) => { const item = { _id: `77c0000000000000000002${String(invites.length + 1).padStart(2, "0")}`, createdAt: new Date(), respondedAt: null, ...data }; invites.push(item); return item; };
  Invitation.find = (filter) => query(invites.filter((item) => (!filter.teamId || String(item.teamId) === String(filter.teamId)) && (!filter.invitedStudentId || String(item.invitedStudentId) === String(filter.invitedStudentId))));
  Invitation.findById = (id) => query(invites.find((item) => String(item._id) === String(id)) || null);
  Invitation.findOneAndUpdate = (filter, update) => {
    const item = invites.find((invite) => String(invite._id) === String(filter._id) && (!filter.status || invite.status === filter.status) && (!filter.expiresAt || invite.expiresAt > filter.expiresAt.$gt));
    if (item) Object.assign(item, update.$set);
    return query(item || null);
  };
  Invitation.updateOne = async (filter, update) => {
    const item = invites.find((invite) => String(invite._id) === String(filter._id) && (!filter.status || invite.status === filter.status));
    if (item) Object.assign(item, update.$set);
    return { modifiedCount: item ? 1 : 0 };
  };
  Invitation.updateMany = async (filter, update) => {
    let modifiedCount = 0;
    for (const item of invites) {
      const matches = (!filter._id || (filter._id.$ne ? String(item._id) !== String(filter._id.$ne) : String(item._id) === String(filter._id)))
        && (!filter.teamId || (filter.teamId.$in ? filter.teamId.$in.some((id) => String(id) === String(item.teamId)) : String(item.teamId) === String(filter.teamId)))
        && (!filter.invitedStudentId || String(item.invitedStudentId) === String(filter.invitedStudentId))
        && (!filter.eventId || String(item.eventId) === String(filter.eventId))
        && (!filter.status || item.status === filter.status)
        && (!filter.expiresAt || item.expiresAt <= filter.expiresAt.$lte);
      if (matches) { Object.assign(item, update.$set); modifiedCount += 1; }
    }
    return { modifiedCount };
  };
  JoinRequest.updateMany = async () => ({ modifiedCount: 0 });
});

after(() => {
  server.close();
  Object.assign(Student, { findById: originals.studentFindById, find: originals.studentFind });
  Object.assign(Team, { findById: originals.teamFindById, find: originals.teamFind, findOneAndUpdate: originals.teamFindOneAndUpdate, updateOne: originals.teamUpdateOne });
  Hackathon.find = originals.hackathonFind;
  Object.assign(Invitation, { exists: originals.invitationExists, countDocuments: originals.invitationCountDocuments, create: originals.invitationCreate, find: originals.invitationFind, findById: originals.invitationFindById, findOneAndUpdate: originals.invitationFindOneAndUpdate, updateMany: originals.invitationUpdateMany, updateOne: originals.invitationUpdateOne });
  JoinRequest.updateMany = originals.joinRequestUpdateMany;
});
beforeEach(() => {
  team = { _id: teamId, eventId, leaderId, members: [leaderId], maxSize: 3, status: "recruiting", lookingForMembers: true, name: "Build Crew", requiredSkills: ["Node.js", "MongoDB"], projectDescription: "A campus tool" };
  otherTeam = { _id: otherTeamId, eventId: "65c000000000000000000299", leaderId: outsiderId, members: [outsiderId], maxSize: 3, status: "recruiting" };
  invites = [];
});

test("send invitation checks login and leader, cleans message, and never returns private data", async () => {
  assert.equal((await request(`/api/teams/${teamId}/invitations`, { auth: false, method: "POST", body: { studentId: inviteeId } })).status, 401);
  assert.equal((await request(`/api/teams/${teamId}/invitations`, { id: outsiderId, method: "POST", body: { studentId: inviteeId } })).status, 403);
  const response = await request(`/api/teams/${teamId}/invitations`, { method: "POST", body: { studentId: inviteeId, message: "  <b>Join our team</b>  " } });
  const data = await response.json();
  assert.equal(response.status, 201);
  assert.equal(data.invitation.message, "Join our team");
  assert.equal(data.invitation.student.fullName, "Invitee Person");
  assert.ok(!JSON.stringify(data).includes("@private.test"));
  assert.ok(!JSON.stringify(data).includes("passwordHash"));
});

test("send invitation rejects unavailable students, duplicate invites, and overlong messages", async () => {
  assert.equal((await request("/api/teams/66c000000000000000000299/invitations", { method: "POST", body: { studentId: inviteeId } })).status, 404);
  assert.equal((await request(`/api/teams/${teamId}/invitations`, { method: "POST", body: { studentId: leaderId } })).status, 404);
  assert.equal((await request(`/api/teams/${teamId}/invitations`, { method: "POST", body: { studentId: busyId } })).status, 404);
  assert.equal((await request(`/api/teams/${teamId}/invitations`, { method: "POST", body: { studentId: adminId } })).status, 404);
  team.members.push(inviteeTwoId);
  assert.equal((await request(`/api/teams/${teamId}/invitations`, { method: "POST", body: { studentId: inviteeTwoId } })).status, 404);
  team.members = [leaderId];
  otherTeam.eventId = eventId;
  team.problemStatementId = "problem-a";
  otherTeam.problemStatementId = "problem-b";
  assert.equal((await request(`/api/teams/${teamId}/invitations`, { method: "POST", body: { studentId: outsiderId } })).status, 404, "membership in any team for this hackathon blocks an invitation");
  invites = [];
  otherTeam.problemStatementId = "problem-a";
  assert.equal((await request(`/api/teams/${teamId}/invitations`, { method: "POST", body: { studentId: outsiderId } })).status, 404, "membership in any problem team for this hackathon blocks an invitation");
  team.problemStatementId = null;
  otherTeam.problemStatementId = null;
  otherTeam.eventId = "65c000000000000000000299";
  assert.equal((await request(`/api/teams/${teamId}/invitations`, { method: "POST", body: { studentId: inviteeId, message: "x".repeat(301) } })).status, 400);
  assert.equal((await request(`/api/teams/${teamId}/invitations`, { method: "POST", body: { studentId: inviteeId } })).status, 201);
  assert.equal((await request(`/api/teams/${teamId}/invitations`, { method: "POST", body: { studentId: inviteeId } })).status, 409);
});

test("a declined invitation can be sent again", async () => {
  const first = await request(`/api/teams/${teamId}/invitations`, { method: "POST", body: { studentId: inviteeId } });
  const { invitation } = await first.json();
  assert.equal((await request(`/api/invitations/${invitation.id}/decline`, { id: inviteeId, method: "POST", body: {} })).status, 200);
  assert.equal((await request(`/api/teams/${teamId}/invitations`, { method: "POST", body: { studentId: inviteeId } })).status, 201);
});

test("send rejects closed/full teams and limits pending invitations to ten", async () => {
  team.status = "closed";
  assert.equal((await request(`/api/teams/${teamId}/invitations`, { method: "POST", body: { studentId: inviteeId } })).status, 400);
  team.status = "recruiting"; team.maxSize = 1;
  assert.equal((await request(`/api/teams/${teamId}/invitations`, { method: "POST", body: { studentId: inviteeId } })).status, 400);
  team.maxSize = 5;
  invites = Array.from({ length: 10 }, (_, i) => ({ _id: `77c0000000000000000003${String(i).padStart(2, "0")}`, teamId, invitedStudentId: `64c0000000000000000003${String(i).padStart(2, "0")}`, status: "pending", expiresAt: new Date(Date.now() + 100000) }));
  assert.equal((await request(`/api/teams/${teamId}/invitations`, { method: "POST", body: { studentId: inviteeId } })).status, 400);
});

test("accept adds the invited student atomically, closes a now-full team, and rejects a stranger", async () => {
  team.maxSize = 2;
  const created = await request(`/api/teams/${teamId}/invitations`, { method: "POST", body: { studentId: inviteeId } });
  const { invitation } = await created.json();
  assert.equal((await request(`/api/invitations/${invitation.id}/accept`, { id: outsiderId, method: "POST", body: {} })).status, 403);
  const accepted = await request(`/api/invitations/${invitation.id}/accept`, { id: inviteeId, method: "POST", body: {} });
  const body = await accepted.json();
  assert.equal(accepted.status, 200);
  assert.deepEqual(team.members, [leaderId, inviteeId]);
  assert.equal(team.status, "full");
  assert.equal(team.lookingForMembers, false);
  assert.equal(body.invitation.status, "accepted");
});

test("two students cannot take the last place; other pending event invitations are cancelled", async () => {
  team.maxSize = 2;
  otherTeam.eventId = eventId;
  const first = await request(`/api/teams/${teamId}/invitations`, { method: "POST", body: { studentId: inviteeId } });
  const firstBody = await first.json();
  const second = await request(`/api/teams/${teamId}/invitations`, { method: "POST", body: { studentId: inviteeTwoId } });
  const secondBody = await second.json();
  const otherEventInvite = await request(`/api/teams/${otherTeamId}/invitations`, { id: outsiderId, method: "POST", body: { studentId: inviteeId } });
  const otherEventInviteBody = await otherEventInvite.json();
  assert.equal(otherEventInvite.status, 201);
  const accepts = await Promise.all([
    request(`/api/invitations/${firstBody.invitation.id}/accept`, { id: inviteeId, method: "POST", body: {} }),
    request(`/api/invitations/${secondBody.invitation.id}/accept`, { id: inviteeTwoId, method: "POST", body: {} }),
  ]);
  assert.deepEqual(accepts.map((result) => result.status).sort(), [200, 400]);
  assert.equal(team.members.length, 2);
  assert.equal(team.status, "full");
  const firstStatus = invites.find((invite) => invite._id === firstBody.invitation.id).status;
  const secondStatus = invites.find((invite) => invite._id === secondBody.invitation.id).status;
  assert.deepEqual([firstStatus, secondStatus].sort(), ["accepted", "cancelled"]);
  const winningStudent = firstStatus === "accepted" ? inviteeId : inviteeTwoId;
  assert.equal(invites.find((invite) => invite._id === otherEventInviteBody.invitation.id).status, winningStudent === inviteeId ? "cancelled" : "pending");
});

test("expired invites cannot be accepted and are changed to expired", async () => {
  const item = { _id: "77c000000000000000000299", teamId, eventId, invitedStudentId: inviteeId, invitedById: leaderId, status: "pending", expiresAt: new Date(Date.now() - 1000) };
  invites.push(item);
  const response = await request(`/api/invitations/${item._id}/accept`, { id: inviteeId, method: "POST", body: {} });
  assert.equal(response.status, 400);
  assert.equal(item.status, "expired");
  assert.deepEqual(team.members, [leaderId]);
});

test("received list is private to its student and contains no contact email", async () => {
  invites.push({ _id: "77c000000000000000000298", teamId, eventId, invitedStudentId: inviteeId, invitedById: leaderId, status: "pending", message: "Hello", expiresAt: new Date(Date.now() + 86400000), createdAt: new Date() });
  const response = await request("/api/invitations/received", { id: inviteeId });
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.items.length, 1);
  assert.equal(data.items[0].matchedSkills[0], "Node.js");
  assert.ok(!JSON.stringify(data).includes("@private.test"));
  const countResponse = await request("/api/invitations/received/count", { id: inviteeId });
  assert.equal(countResponse.status, 200);
  assert.equal((await countResponse.json()).pending, 1);
  const otherInbox = await request("/api/invitations/received", { id: outsiderId });
  assert.deepEqual((await otherInbox.json()).items, []);
});

test("reading the inbox changes expired invitations to expired", async () => {
  const item = { _id: "77c000000000000000000296", teamId, eventId, invitedStudentId: inviteeId, invitedById: leaderId, status: "pending", expiresAt: new Date(Date.now() - 1000), createdAt: new Date() };
  invites.push(item);
  const response = await request("/api/invitations/received", { id: inviteeId });
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(item.status, "expired");
  assert.equal(data.items[0].status, "expired");
});

test("decline changes status and team sent list contains no emails", async () => {
  const item = { _id: "77c000000000000000000297", teamId, eventId, invitedStudentId: inviteeId, invitedById: leaderId, status: "pending", expiresAt: new Date(Date.now() + 86400000), createdAt: new Date() };
  invites.push(item);
  const declined = await request(`/api/invitations/${item._id}/decline`, { id: inviteeId, method: "POST", body: {} });
  assert.equal(declined.status, 200);
  assert.equal(item.status, "declined");
  const pending = { ...item, _id: "77c000000000000000000295", status: "pending" };
  invites.push(pending);
  assert.equal((await request(`/api/invitations/${pending._id}/cancel`, { id: inviteeId, method: "POST", body: {} })).status, 403);
  assert.equal((await request(`/api/invitations/${pending._id}/cancel`, { method: "POST", body: {} })).status, 200);
  assert.equal(pending.status, "cancelled");
  const sent = await request(`/api/teams/${teamId}/invitations`);
  const body = await sent.json();
  assert.equal(sent.status, 200);
  assert.ok(!JSON.stringify(body).includes("@private.test"));
});
