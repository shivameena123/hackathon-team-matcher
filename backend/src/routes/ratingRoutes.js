import { Router } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import Hackathon from "../models/Hackathon.js";
import Rating from "../models/Rating.js";
import Student from "../models/Student.js";
import Team from "../models/Team.js";
import { requireAuth } from "../middleware/auth.js";
import { logRouteError } from "../utils/routeErrors.js";

const router = Router();
const validId = (id) => /^[a-f\d]{24}$/i.test(String(id || ""));
const sameId = (left, right) => String(left?._id ?? left) === String(right?._id ?? right);
const memberIdsFor = (team) => {
  const members = Array.isArray(team.members) ? [...team.members] : [];
  if (team.leaderId && !members.some((id) => sameId(id, team.leaderId))) members.unshift(team.leaderId);
  return members;
};
const writeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (request) => request.user?._id ? String(request.user._id) : ipKeyGenerator(request.ip),
  message: { message: "Too many rating changes. Please try again in 15 minutes." },
});

function cleanComment(value) {
  if (value === undefined) return "";
  if (typeof value !== "string") throw Object.assign(new Error("Comment must be text."), { status: 400 });
  if (value.length > 300) throw Object.assign(new Error("Comment must be 300 characters or fewer."), { status: 400 });
  const trimmed = value.trim();
  if (/(?:https?:\/\/|www\.|\bhref\s*=|\b[a-z\d-]+\.(?:com|org|net|edu|io|dev|in)(?:\b|\/))/i.test(trimmed)) {
    throw Object.assign(new Error("Comments cannot contain links."), { status: 400 });
  }
  return trimmed.replace(/<[^>]*>/g, "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
}

export async function getRatingSummary(studentId) {
  const [summary] = await Rating.aggregate([
    { $match: { toStudentId: studentId } },
    { $group: { _id: null, average: { $avg: "$score" }, count: { $sum: 1 } } },
  ]);
  const count = summary?.count || 0;
  const visible = count >= 3;
  return { average: visible ? Math.round(summary.average * 10) / 10 : null, count, visible };
}

function publicRating({ score, comment, createdAt, teamName, eventName }) {
  return { score, comment: comment || "", createdAt, teamName, eventName };
}

router.use(requireAuth);

router.get("/teams/:id/ratings/mine", async (request, response) => {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Team not found." });
  try {
    const team = await Team.findById(request.params.id).lean();
    if (!team) return response.status(404).json({ message: "Team not found." });
    const members = memberIdsFor(team);
    if (!members.some((id) => sameId(id, request.user._id))) return response.status(403).json({ message: "Only team members can rate teammates." });
    if (members.length < 2) return response.json({ items: [], message: "Rate teammates once your team has more members." });
    const otherIds = members.filter((id) => !sameId(id, request.user._id));
    const [students, ratings] = await Promise.all([
      Student.find({ _id: { $in: otherIds } }).select("fullName year branch").lean(),
      Rating.find({ teamId: team._id, fromStudentId: request.user._id, toStudentId: { $in: otherIds } }).select("toStudentId score comment").lean(),
    ]);
    const byRecipient = new Map(ratings.map((rating) => [String(rating.toStudentId), { score: rating.score, comment: rating.comment || "" }]));
    const items = students.map((student) => ({
      studentId: String(student._id), fullName: student.fullName, year: student.year, branch: student.branch || "",
      myRating: byRecipient.get(String(student._id)) || null,
    }));
    return response.json({ items });
  } catch (error) {
    logRouteError("GET /teams/:id/ratings/mine", error);
    return response.status(500).json({ message: "Could not load teammate ratings." });
  }
});

router.put("/teams/:id/ratings/:studentId", writeLimiter, async (request, response) => {
  if (!validId(request.params.id) || !validId(request.params.studentId)) return response.status(404).json({ message: "Team or student not found." });
  const score = request.body?.score;
  if (!Number.isInteger(score) || score < 1 || score > 5) return response.status(400).json({ message: "Score must be a whole number from 1 to 5." });
  let comment;
  try { comment = cleanComment(request.body?.comment); }
  catch (error) { return response.status(error.status || 400).json({ message: error.message }); }
  try {
    const team = await Team.findById(request.params.id).lean();
    if (!team) return response.status(404).json({ message: "Team not found." });
    const members = memberIdsFor(team);
    const authorIsMember = members.some((id) => sameId(id, request.user._id));
    const targetIsMember = members.some((id) => sameId(id, request.params.studentId));
    if (!authorIsMember) return response.status(403).json({ message: "Both people must be current members of this team." });
    if (members.length < 2) return response.status(400).json({ message: "A team needs at least two members before ratings can be added." });
    if (!targetIsMember) return response.status(403).json({ message: "Both people must be current members of this team." });
    if (sameId(request.user._id, request.params.studentId)) return response.status(400).json({ message: "You cannot rate yourself." });
    const rating = await Rating.findOneAndUpdate(
      { teamId: team._id, fromStudentId: request.user._id, toStudentId: request.params.studentId },
      { $set: { score, comment } },
      { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true },
    ).select("score comment createdAt updatedAt").lean();
    return response.json({ rating: { score: rating.score, comment: rating.comment || "", createdAt: rating.createdAt, updatedAt: rating.updatedAt } });
  } catch (error) {
    logRouteError("PUT /teams/:id/ratings/:studentId", error);
    if (error?.name === "ValidationError" || error?.code === 11000) return response.status(400).json({ message: error.message || "Check the rating details." });
    return response.status(500).json({ message: "Could not save this rating." });
  }
});

router.delete("/teams/:id/ratings/:studentId", writeLimiter, async (request, response) => {
  if (!validId(request.params.id) || !validId(request.params.studentId)) return response.status(404).json({ message: "Team or student not found." });
  try {
    const team = await Team.findById(request.params.id).lean();
    if (!team) return response.status(404).json({ message: "Team not found." });
    const ownRating = await Rating.findOne({ teamId: team._id, fromStudentId: request.user._id, toStudentId: request.params.studentId }).select("_id").lean();
    if (!ownRating) {
      const anotherRating = await Rating.findOne({ teamId: team._id, toStudentId: request.params.studentId }).select("_id").lean();
      return response.status(anotherRating ? 403 : 404).json({ message: anotherRating ? "You can remove only your own rating." : "Your rating was not found." });
    }
    await Rating.deleteOne({ teamId: team._id, fromStudentId: request.user._id, toStudentId: request.params.studentId });
    return response.json({ message: "Rating removed." });
  } catch (error) {
    logRouteError("DELETE /teams/:id/ratings/:studentId", error);
    return response.status(500).json({ message: "Could not remove this rating." });
  }
});

router.get("/students/:id/rating-summary", async (request, response) => {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Student not found." });
  try {
    const student = await Student.findById(request.params.id).select("_id").lean();
    if (!student) return response.status(404).json({ message: "Student not found." });
    return response.json(await getRatingSummary(student._id));
  } catch (error) {
    logRouteError("GET /students/:id/rating-summary", error);
    return response.status(500).json({ message: "Could not load the rating summary." });
  }
});

router.get("/ratings/received", async (request, response) => {
  const requestedLimit = Number.parseInt(request.query.limit, 10);
  const limit = Number.isInteger(requestedLimit) ? Math.max(1, Math.min(20, requestedLimit)) : 20;
  const requestedPage = Number.parseInt(request.query.page, 10);
  const page = Number.isInteger(requestedPage) ? Math.max(1, requestedPage) : 1;
  try {
    const [ratings, total] = await Promise.all([
      Rating.find({ toStudentId: request.user._id }).select("score comment createdAt teamId").sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Rating.countDocuments({ toStudentId: request.user._id }),
    ]);
    const teamIds = [...new Set(ratings.map((rating) => String(rating.teamId)))];
    const teams = teamIds.length ? await Team.find({ _id: { $in: teamIds } }).select("_id name projectName eventId").lean() : [];
    const eventIds = [...new Set(teams.map((team) => String(team.eventId)))];
    const events = eventIds.length ? await Hackathon.find({ _id: { $in: eventIds } }).select("_id name").lean() : [];
    const teamById = new Map(teams.map((team) => [String(team._id), team]));
    const eventById = new Map(events.map((event) => [String(event._id), event]));
    const items = ratings.map((rating) => {
      const team = teamById.get(String(rating.teamId));
      const event = team ? eventById.get(String(team.eventId)) : null;
      return publicRating({ score: rating.score, comment: rating.comment, createdAt: rating.createdAt, teamName: team?.name || team?.projectName || "Hackathon team", eventName: event?.name || "Hackathon" });
    });
    return response.json({ items, page, limit, total, hasMore: page * limit < total });
  } catch (error) {
    logRouteError("GET /ratings/received", error);
    return response.status(500).json({ message: "Could not load received feedback." });
  }
});

export default router;
