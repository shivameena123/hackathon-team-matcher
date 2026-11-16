import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import Hackathon from "../src/models/Hackathon.js";
import Rating from "../src/models/Rating.js";
import Student from "../src/models/Student.js";
import Team from "../src/models/Team.js";
import ratingRoutes from "../src/routes/ratingRoutes.js";

process.env.JWT_SECRET = "rating-route-tests-secret-at-least-32-characters";
const leaderId = "64c000000000000000000201";
const memberId = "64c000000000000000000202";
const thirdId = "64c000000000000000000203";
const outsiderId = "64c000000000000000000204";
const eventId = "65c000000000000000000201";
const teamId = "66c000000000000000000201";
const people = [
  { _id: leaderId, fullName: "Asha Leader", year: 3, branch: "Computer Science", role: "student", email: "private1@example.com", passwordHash: "secret" },
  { _id: memberId, fullName: "Bala Member", year: 2, branch: "IT", role: "student", email: "private2@example.com", passwordHash: "secret" },
  { _id: thirdId, fullName: "Chitra Member", year: 1, branch: "Design", role: "student", email: "private3@example.com" },
  { _id: outsiderId, fullName: "Dev Outsider", role: "student" },
];
const app = express(); app.use(express.json()); app.use("/api", ratingRoutes);
const server = app.listen(0); let url; let originals; let team; let ratings;
const clone = (value) => value ? structuredClone(value) : null;
function chain(value) {
  return { select() { return this; }, sort() { return this; }, skip() { return this; }, limit() { return this; }, lean() { return Promise.resolve(clone(value)); }, then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); } };
}
function token(id = leaderId) { return jwt.sign({ sub: id }, process.env.JWT_SECRET); }
async function call(path, { method = "GET", id = leaderId, body, auth = true } = {}) {
  return fetch(`${url}${path}`, { method, headers: { ...(auth ? { authorization: `Bearer ${token(id)}` } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
}

before(() => {
  url = `http://127.0.0.1:${server.address().port}`;
  originals = {
    studentFindById: Student.findById, studentFind: Student.find, hackathonFind: Hackathon.find,
    teamFindById: Team.findById, teamFind: Team.find,
    ratingAggregate: Rating.aggregate, ratingFind: Rating.find, ratingFindOne: Rating.findOne, ratingFindOneAndUpdate: Rating.findOneAndUpdate,
    ratingDeleteOne: Rating.deleteOne, ratingCountDocuments: Rating.countDocuments,
  };
  Student.findById = (id) => chain(people.find((person) => String(person._id) === String(id)) || null);
  Student.find = ({ _id } = {}) => chain(people.filter((person) => _id?.$in?.some((item) => String(item) === String(person._id))).map(({ _id: id, fullName, year, branch }) => ({ _id: id, fullName, year, branch })));
  Team.findById = (id) => chain(String(id) === teamId ? team : null);
  Team.find = ({ _id } = {}) => chain(_id?.$in?.some((id) => String(id) === String(team._id)) ? [team] : []);
  Hackathon.find = () => chain([{ _id: eventId, name: "Campus Hackathon" }]);
  Rating.aggregate = async (pipeline) => {
    const student = pipeline[0].$match.toStudentId;
    const relevant = ratings.filter((rating) => String(rating.toStudentId) === String(student));
    return relevant.length ? [{ average: relevant.reduce((total, rating) => total + rating.score, 0) / relevant.length, count: relevant.length }] : [];
  };
  Rating.find = (query) => chain(ratings.filter((rating) => {
    if (query.teamId && String(rating.teamId) !== String(query.teamId)) return false;
    if (query.fromStudentId && String(rating.fromStudentId) !== String(query.fromStudentId)) return false;
    if (query.toStudentId?.$in) return query.toStudentId.$in.some((id) => String(id) === String(rating.toStudentId));
    if (query.toStudentId && String(rating.toStudentId) !== String(query.toStudentId)) return false;
    return true;
  }));
  Rating.findOneAndUpdate = (filter, update) => {
    let rating = ratings.find((item) => String(item.teamId) === String(filter.teamId) && String(item.fromStudentId) === String(filter.fromStudentId) && String(item.toStudentId) === String(filter.toStudentId));
    if (!rating) { rating = { _id: `rating-${ratings.length + 1}`, ...filter, createdAt: new Date() }; ratings.push(rating); }
    Object.assign(rating, update.$set, { updatedAt: new Date() });
    return chain(rating);
  };
  Rating.findOne = (filter) => chain(ratings.find((item) => String(item.teamId) === String(filter.teamId) && String(item.toStudentId) === String(filter.toStudentId) && (!filter.fromStudentId || String(item.fromStudentId) === String(filter.fromStudentId))) || null);
  Rating.deleteOne = async (filter) => {
    const index = ratings.findIndex((item) => String(item.teamId) === String(filter.teamId) && String(item.fromStudentId) === String(filter.fromStudentId) && String(item.toStudentId) === String(filter.toStudentId));
    if (index < 0) return { deletedCount: 0 };
    ratings.splice(index, 1); return { deletedCount: 1 };
  };
  Rating.countDocuments = async (query) => ratings.filter((item) => String(item.toStudentId) === String(query.toStudentId)).length;
});

after(() => {
  server.close();
  Object.assign(Student, { findById: originals.studentFindById, find: originals.studentFind });
  Hackathon.find = originals.hackathonFind;
  Object.assign(Team, { findById: originals.teamFindById, find: originals.teamFind });
  Object.assign(Rating, { aggregate: originals.ratingAggregate, find: originals.ratingFind, findOne: originals.ratingFindOne, findOneAndUpdate: originals.ratingFindOneAndUpdate, deleteOne: originals.ratingDeleteOne, countDocuments: originals.ratingCountDocuments });
});

beforeEach(() => {
  team = { _id: teamId, eventId, name: "Build Together", leaderId, members: [leaderId, memberId, thirdId] };
  ratings = [];
});

test("all rating endpoints require a login", async () => {
  assert.equal((await call(`/api/teams/${teamId}/ratings/mine`, { auth: false })).status, 401);
  assert.equal((await call(`/api/teams/${teamId}/ratings/${memberId}`, { method: "PUT", auth: false, body: { score: 4 } })).status, 401);
  assert.equal((await call(`/api/students/${memberId}/rating-summary`, { auth: false })).status, 401);
  assert.equal((await call("/api/ratings/received", { auth: false })).status, 401);
});

test("member rating list includes teammate details and only this member's own ratings", async () => {
  ratings.push({ teamId, fromStudentId: leaderId, toStudentId: memberId, score: 4, comment: "Helpful" }, { teamId, fromStudentId: thirdId, toStudentId: memberId, score: 1, comment: "Private" });
  const response = await call(`/api/teams/${teamId}/ratings/mine`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body.items.map((item) => item.studentId), [memberId, thirdId]);
  assert.deepEqual(body.items[0].myRating, { score: 4, comment: "Helpful" });
  assert.equal(body.items[1].myRating, null);
  assert.ok(!JSON.stringify(body).includes("@example.com"));
  assert.ok(!JSON.stringify(body).includes("passwordHash"));
});

test("rating writes validate eligibility, score and plain comments, and the second PUT updates the first", async () => {
  let response = await call(`/api/teams/${teamId}/ratings/${memberId}`, { method: "PUT", body: { score: 5, comment: "  Great teammate  " } });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).rating.comment, "Great teammate");
  response = await call(`/api/teams/${teamId}/ratings/${memberId}`, { method: "PUT", body: { score: 3, comment: "Updated" } });
  assert.equal(response.status, 200);
  assert.equal(ratings.length, 1);
  assert.equal(ratings[0].score, 3);
  assert.equal(ratings[0].comment, "Updated");
  for (const score of [0, 6, 2.5, "4"]) assert.equal((await call(`/api/teams/${teamId}/ratings/${memberId}`, { method: "PUT", body: { score } })).status, 400);
  assert.equal((await call(`/api/teams/${teamId}/ratings/${memberId}`, { method: "PUT", body: { score: 4, comment: "Visit https://example.com" } })).status, 400);
  assert.equal((await call(`/api/teams/${teamId}/ratings/${memberId}`, { method: "PUT", body: { score: 4, comment: "x".repeat(301) } })).status, 400);
  assert.equal((await call(`/api/teams/${teamId}/ratings/${leaderId}`, { method: "PUT", body: { score: 4 } })).status, 400);
  assert.equal((await call(`/api/teams/${teamId}/ratings/${outsiderId}`, { method: "PUT", body: { score: 4 } })).status, 403);
});

test("non-members cannot list ratings; a single-member team cannot rate; missing teams return 404", async () => {
  assert.equal((await call(`/api/teams/${teamId}/ratings/mine`, { id: outsiderId })).status, 403);
  team.members = [leaderId];
  assert.equal((await call(`/api/teams/${teamId}/ratings/mine`)).status, 200);
  assert.equal((await call(`/api/teams/${teamId}/ratings/${memberId}`, { method: "PUT", body: { score: 4 } })).status, 400);
  assert.equal((await call("/api/teams/66c000000000000000000299/ratings/mine")).status, 404);
});

test("only the author can delete their rating", async () => {
  ratings.push({ teamId, fromStudentId: leaderId, toStudentId: memberId, score: 4, comment: "Good" });
  assert.equal((await call(`/api/teams/${teamId}/ratings/${memberId}`, { method: "DELETE", id: thirdId })).status, 403);
  assert.equal((await call(`/api/teams/${teamId}/ratings/${memberId}`, { method: "DELETE" })).status, 200);
  assert.equal(ratings.length, 0);
});

test("summary stays hidden below three ratings and shows a one-decimal average at three", async () => {
  ratings.push({ toStudentId: memberId, score: 4 }, { toStudentId: memberId, score: 5 });
  let response = await call(`/api/students/${memberId}/rating-summary`);
  assert.deepEqual(await response.json(), { average: null, count: 2, visible: false });
  ratings.push({ toStudentId: memberId, score: 3 });
  response = await call(`/api/students/${memberId}/rating-summary`);
  assert.deepEqual(await response.json(), { average: 4, count: 3, visible: true });
});

test("received ratings omit authors and remain after membership changes", async () => {
  ratings.push({ teamId, fromStudentId: leaderId, toStudentId: memberId, score: 5, comment: "A thoughtful teammate", createdAt: new Date() });
  team.members = [leaderId, thirdId];
  const response = await call("/api/ratings/received", { id: memberId });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.items[0].score, 5);
  assert.equal(body.items[0].teamName, "Build Together");
  assert.equal(body.items[0].eventName, "Campus Hackathon");
  assert.ok(!("fromStudentId" in body.items[0]));
  assert.ok(!JSON.stringify(body).includes("@example.com"));
});
