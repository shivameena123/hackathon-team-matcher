import { Router } from "express";
import rateLimit from "express-rate-limit";
import Hackathon from "../models/Hackathon.js";
import Team from "../models/Team.js";
import Student from "../models/Student.js";
import JoinRequest from "../models/JoinRequest.js";
import { normalizeSkills, skillComparisonKey } from "../utils/skills.js";
import { optionalAuth, requireAdmin, requireAuth } from "../middleware/auth.js";
import { AIConfigurationError, AIExtractionError, extractHackathonFromText } from "../services/aiExtractor.js";
import { cleanString, HackathonFieldError, validateExtractedHackathon, validateHackathonInput } from "../utils/hackathonValidation.js";

const router = Router();
const extractLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (request) => String(request.user._id),
});
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const validId = (id) => /^[a-f\d]{24}$/i.test(id);
const sameId = (left, right) => String(left?._id ?? left) === String(right?._id ?? right);
const modelMode = (mode) => mode === "offline" ? "in-person" : mode;
const apiMode = (mode) => mode === "in-person" ? "offline" : mode;

function eventView(event, { privateFields = false } = {}) {
  const data = typeof event.toObject === "function" ? event.toObject() : event;
  const view = {
    id: String(data._id),
    title: data.name,
    organizerName: data.organizer || "",
    description: data.description || "",
    themes: data.themes || [],
    requiredSkills: normalizeSkills(data.requiredSkills),
    mode: apiMode(data.mode),
    location: data.location || "",
    startDate: data.startDate ? new Date(data.startDate).toISOString() : null,
    endDate: data.endDate ? new Date(data.endDate).toISOString() : null,
    registrationDeadline: data.registrationDeadline ? new Date(data.registrationDeadline).toISOString() : null,
    teamSizeMin: data.teamSizeMin,
    teamSizeMax: data.teamSizeMax,
    registrationLink: data.registrationLink || "",
    status: data.status,
  };
  if (privateFields) {
    view.source = data.source;
    view.rejectionReason = data.rejectionReason || "";
    view.createdAt = data.createdAt;
    view.updatedAt = data.updatedAt;
  }
  return view;
}

function adminPendingView(event) {
  const data = typeof event.toObject === "function" ? event.toObject() : event;
  return {
    ...eventView(data, { privateFields: true }),
    createdBy: data.createdBy && typeof data.createdBy === "object" ? { id: String(data.createdBy._id), name: data.createdBy.fullName } : null,
    originalEmailText: data.source === "email" ? data.originalEmailText || "" : "",
  };
}

function modelInput(event) {
  return {
    title: event.name,
    organizerName: event.organizer || "",
    description: event.description || "",
    themes: event.themes || [],
    requiredSkills: normalizeSkills(event.requiredSkills),
    mode: apiMode(event.mode),
    location: event.location || "",
    startDate: event.startDate,
    endDate: event.endDate,
    registrationDeadline: event.registrationDeadline || "",
    teamSizeMin: event.teamSizeMin,
    teamSizeMax: event.teamSizeMax,
    registrationLink: event.registrationLink || "",
  };
}

function sendFieldError(response, error) {
  if (error instanceof HackathonFieldError) return response.status(400).json({ message: error.message, field: error.field });
  if (error?.name === "ValidationError") {
    const first = Object.values(error.errors)[0];
    return response.status(400).json({ message: first?.message || "Check the hackathon details and try again.", field: first?.path || "hackathon" });
  }
  return response.status(500).json({ message: "Could not complete the hackathon request." });
}

async function duplicateExists(title, startDate, exceptId) {
  const query = {
    name: new RegExp(`^${escapeRegex(title)}$`, "i"),
    startDate,
    status: { $in: ["pending", "approved"] },
  };
  if (exceptId) query._id = { $ne: exceptId };
  return Boolean(await Hackathon.exists(query));
}

function buildPublicQuery(request, response) {
  const query = { status: "approved" };
  if (request.query.mode) {
    const mode = String(request.query.mode).trim().toLowerCase();
    if (!["online", "offline", "hybrid"].includes(mode)) throw new HackathonFieldError("mode", "Choose online, offline, or hybrid.");
    query.mode = modelMode(mode);
  }
  if (request.query.theme) query.themes = new RegExp(escapeRegex(String(request.query.theme).trim()), "i");
  const skillKey = request.query.skill ? skillComparisonKey(String(request.query.skill)) : "";
  if (request.query.search) query.name = new RegExp(escapeRegex(String(request.query.search).trim()), "i");
  const upcoming = request.query.upcoming !== "false";
  if (upcoming) {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    query.endDate = { $gte: today };
  }
  return { query, skillKey };
}

router.get("/", async (request, response) => {
  let filter;
  let skillKey;
  try { ({ query: filter, skillKey } = buildPublicQuery(request, response)); }
  catch (error) { return sendFieldError(response, error); }
  const page = Math.max(1, Number.parseInt(request.query.page, 10) || 1);
  const limit = Math.min(20, Math.max(1, Number.parseInt(request.query.limit, 10) || 9));
  try {
    let total;
    let events;
    if (skillKey) {
      const matchingEvents = (await Hackathon.find(filter).sort({ startDate: 1 }).lean())
        .filter((event) => normalizeSkills(event.requiredSkills).some((skill) => skillComparisonKey(skill) === skillKey));
      total = matchingEvents.length;
      events = matchingEvents.slice((page - 1) * limit, page * limit);
    } else {
      [total, events] = await Promise.all([
        Hackathon.countDocuments(filter),
        Hackathon.find(filter).sort({ startDate: 1 }).skip((page - 1) * limit).limit(limit).lean(),
      ]);
    }
    return response.json({ items: events.map((event) => eventView(event)), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch { return response.status(500).json({ message: "Could not load hackathons." }); }
});

router.post("/extract", requireAuth, extractLimiter, async (request, response) => {
  const text = request.body?.emailText;
  if (typeof text !== "string" || !text.trim()) return response.status(400).json({ message: "Paste the hackathon email text first.", field: "emailText" });
  if (text.length > 8000) return response.status(400).json({ message: "Email text must be 8,000 characters or fewer.", field: "emailText" });
  try {
    const extracted = await extractHackathonFromText(text);
    return response.json({ fields: validateExtractedHackathon(extracted) });
  } catch (error) {
    if (error instanceof AIConfigurationError) return response.status(503).json({ message: "Email extraction is not configured" });
    if (error instanceof AIExtractionError) return response.status(502).json({ message: error.message });
    return response.status(502).json({ message: "Could not extract hackathon details right now." });
  }
});

router.get("/:id/teams", optionalAuth, async (request, response) => {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Approved hackathon not found." });
  try {
    const event = await Hackathon.findById(request.params.id).select("name status endDate").lean();
    if (!event || event.status !== "approved") return response.status(404).json({ message: "Approved hackathon not found." });
    const teams = await Team.find({ eventId: event._id }).sort({ createdAt: -1 }).lean();
    const memberIdsByTeam = new Map(teams.map((team) => {
      const memberIds = Array.isArray(team.members) ? [...team.members] : [];
      if (team.leaderId && !memberIds.some((memberId) => String(memberId) === String(team.leaderId))) memberIds.unshift(team.leaderId);
      return [String(team._id), memberIds];
    }));
    const memberIds = [...new Set([...memberIdsByTeam.values()].flat().map(String))];
    const [students, pendingRequests] = await Promise.all([
      memberIds.length ? Student.find({ _id: { $in: memberIds } }).select("fullName skills").lean() : [],
      request.user && teams.length ? JoinRequest.find({ studentId: request.user._id, teamId: { $in: teams.map((team) => team._id) }, status: "pending", expiresAt: { $gt: new Date() } }).select("_id teamId").lean() : [],
    ]);
    const studentById = new Map(students.map((student) => [String(student._id), student]));
    const pendingByTeam = new Map(pendingRequests.map((item) => [String(item.teamId), item]));
    const viewerHasTeam = request.user ? teams.some((team) => {
      const ids = memberIdsByTeam.get(String(team._id)) || [];
      return ids.some((memberId) => String(memberId) === String(request.user._id));
    }) : false;
    const ownSkillKeys = new Set(normalizeSkills(request.user?.skills).map(skillComparisonKey));
    const eventEnded = Boolean(event.endDate && new Date(event.endDate) < new Date());
    const items = teams.map((team) => {
      const teamMemberIds = memberIdsByTeam.get(String(team._id)) || [];
      const teamProfiles = teamMemberIds.map((memberId) => studentById.get(String(memberId))).filter(Boolean);
      const skillSet = new Set(teamProfiles.flatMap((student) => normalizeSkills(student.skills).map(skillComparisonKey)));
      const missingSkills = normalizeSkills(team.requiredSkills).filter((skill) => !skillSet.has(skillComparisonKey(skill)));
      const matchedSkills = missingSkills.filter((skill) => ownSkillKeys.has(skillComparisonKey(skill)));
      const leader = teamProfiles.find((student) => String(student._id) === String(team.leaderId));
      const status = team.status === "closed" ? "closed" : teamMemberIds.length >= team.maxSize ? "full" : "open";
      const pending = pendingByTeam.get(String(team._id));
      const isMember = request.user && teamMemberIds.some((memberId) => String(memberId) === String(request.user._id));
      return {
        id: String(team._id), teamId: String(team._id), name: team.name || team.projectName || "Hackathon team",
        eventName: event.name, projectDescription: String(team.projectDescription || "").slice(0, 220),
        leaderName: leader?.fullName || "Team leader", memberCount: teamMemberIds.length, maxSize: team.maxSize,
        missingSkills, fit: { matchedSkills, percent: missingSkills.length ? Math.round(matchedSkills.length / missingSkills.length * 100) : 0 },
        lookingForMembers: team.lookingForMembers, status, requestStatus: pending ? "pending" : "none",
        requestId: pending ? String(pending._id) : null, isMember: Boolean(isMember), myTeamForEvent: Boolean(viewerHasTeam && !isMember),
        availability: request.user?.availability || null, isStudent: request.user?.role === "student", eventEnded,
      };
    });
    return response.json({ hackathon: { id: String(event._id), title: event.name }, items });
  } catch { return response.status(500).json({ message: "Could not load teams for this hackathon." }); }
});

router.get("/mine", requireAuth, async (request, response) => {
  try {
    const events = await Hackathon.find({ createdBy: request.user._id }).sort({ createdAt: -1 }).lean();
    return response.json({ items: events.map((event) => eventView(event, { privateFields: true })) });
  } catch { return response.status(500).json({ message: "Could not load your submissions." }); }
});

router.get("/pending", requireAuth, requireAdmin, async (_request, response) => {
  try {
    const events = await Hackathon.find({ status: "pending" }).populate("createdBy", "fullName").select("+originalEmailText").sort({ createdAt: 1 }).lean();
    return response.json({ items: events.map(adminPendingView) });
  } catch { return response.status(500).json({ message: "Could not load pending hackathons." }); }
});

router.post("/", requireAuth, async (request, response) => {
  try {
    const fields = validateHackathonInput(request.body || {});
    if (await duplicateExists(fields.title, fields.startDate)) return response.status(409).json({ message: "A hackathon with this title and start date already exists.", field: "title" });
    const source = request.body?.source ?? "manual";
    if (!["manual", "email"].includes(source)) throw new HackathonFieldError("source", "Choose manual or email as the source.");
    let originalEmailText;
    if (source === "email") {
      const original = request.body?.originalEmailText;
      if (typeof original !== "string" || !original.trim()) throw new HackathonFieldError("originalEmailText", "Add the original email text for an email submission.");
      if (original.length > 8000) throw new HackathonFieldError("originalEmailText", "Email text must be 8,000 characters or fewer.");
      originalEmailText = original.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
    }
    const isAdmin = request.user.role === "admin";
    const now = new Date();
    const event = await Hackathon.create({
      name: fields.title,
      organizer: fields.organizerName,
      description: fields.description,
      themes: fields.themes,
      requiredSkills: fields.requiredSkills,
      mode: fields.mode,
      location: fields.location,
      startDate: fields.startDate,
      endDate: fields.endDate,
      registrationDeadline: fields.registrationDeadline || undefined,
      teamSizeMin: fields.teamSizeMin,
      teamSizeMax: fields.teamSizeMax,
      registrationLink: fields.registrationLink || undefined,
      createdBy: request.user._id,
      status: isAdmin ? "approved" : "pending",
      source,
      ...(originalEmailText ? { originalEmailText } : {}),
      ...(isAdmin ? { reviewedBy: request.user._id, reviewedAt: now } : {}),
    });
    return response.status(201).json({ hackathon: eventView(event, { privateFields: true }) });
  } catch (error) {
    if (error instanceof HackathonFieldError) return sendFieldError(response, error);
    if (error?.code === 11000) return response.status(409).json({ message: "A hackathon with this title and start date already exists.", field: "title" });
    return sendFieldError(response, error);
  }
});

router.patch("/:id/status", requireAuth, requireAdmin, async (request, response) => {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Hackathon not found." });
  const status = request.body?.status;
  if (!["approved", "rejected"].includes(status)) return response.status(400).json({ message: "Choose approved or rejected.", field: "status" });
  let rejectionReason = "";
  if (status === "rejected") {
    try { rejectionReason = cleanString(request.body?.rejectionReason, "rejectionReason", 300, { required: true }); }
    catch (error) { return sendFieldError(response, error); }
  }
  try {
    const event = await Hackathon.findOneAndUpdate(
      { _id: request.params.id, status: "pending" },
      { $set: { status, reviewedBy: request.user._id, reviewedAt: new Date(), rejectionReason } },
      { returnDocument: "after", runValidators: true },
    );
    if (!event) {
      if (await Hackathon.exists({ _id: request.params.id })) return response.status(409).json({ message: "This hackathon has already been reviewed." });
      return response.status(404).json({ message: "Hackathon not found." });
    }
    return response.json({ hackathon: eventView(event, { privateFields: true }) });
  } catch (error) { return sendFieldError(response, error); }
});

router.put("/:id", requireAuth, async (request, response) => {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Hackathon not found." });
  try {
    const event = await Hackathon.findById(request.params.id);
    if (!event) return response.status(404).json({ message: "Hackathon not found." });
    const isOwner = sameId(event.createdBy, request.user._id);
    const isAdmin = request.user.role === "admin";
    if (!isOwner && !isAdmin) return response.status(404).json({ message: "Hackathon not found." });
    if (!isAdmin && event.status !== "pending") return response.status(409).json({ message: "Only pending submissions can be edited." });
    const input = modelInput(event);
    for (const field of ["title", "organizerName", "description", "themes", "requiredSkills", "mode", "location", "startDate", "endDate", "registrationDeadline", "teamSizeMin", "teamSizeMax", "registrationLink"]) {
      if (Object.hasOwn(request.body || {}, field)) input[field] = request.body[field];
    }
    const fields = validateHackathonInput(input);
    if (await duplicateExists(fields.title, fields.startDate, event._id)) return response.status(409).json({ message: "A hackathon with this title and start date already exists.", field: "title" });
    Object.assign(event, {
      name: fields.title,
      organizer: fields.organizerName,
      description: fields.description,
      themes: fields.themes,
      requiredSkills: fields.requiredSkills,
      mode: fields.mode,
      location: fields.location,
      startDate: fields.startDate,
      endDate: fields.endDate,
      registrationDeadline: fields.registrationDeadline || undefined,
      teamSizeMin: fields.teamSizeMin,
      teamSizeMax: fields.teamSizeMax,
      registrationLink: fields.registrationLink || undefined,
    });
    await event.save();
    return response.json({ hackathon: eventView(event, { privateFields: true }) });
  } catch (error) { return sendFieldError(response, error); }
});

router.delete("/:id", requireAuth, async (request, response) => {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Hackathon not found." });
  try {
    const event = await Hackathon.findById(request.params.id);
    if (!event) return response.status(404).json({ message: "Hackathon not found." });
    const isOwner = sameId(event.createdBy, request.user._id);
    const isAdmin = request.user.role === "admin";
    if (!isOwner && !isAdmin) return response.status(404).json({ message: "Hackathon not found." });
    if (!isAdmin && event.status !== "pending") return response.status(409).json({ message: "Only pending submissions can be deleted." });
    await event.deleteOne();
    return response.json({ message: "Hackathon deleted." });
  } catch { return response.status(500).json({ message: "Could not delete the hackathon." }); }
});

async function loadPublicOrPrivateEvent(request, response, next) {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Hackathon not found." });
  try {
    const event = await Hackathon.findById(request.params.id);
    if (!event) return response.status(404).json({ message: "Hackathon not found." });
    request.hackathon = event;
    if (event.status === "approved") return next();
    return requireAuth(request, response, next);
  } catch { return response.status(404).json({ message: "Hackathon not found." }); }
}

router.get("/:id", loadPublicOrPrivateEvent, (request, response) => {
  const event = request.hackathon;
  if (event.status === "approved") return response.json({ hackathon: eventView(event) });
  if (!sameId(event.createdBy, request.user._id) && request.user.role !== "admin") return response.status(404).json({ message: "Hackathon not found." });
  return response.json({ hackathon: eventView(event, { privateFields: true }) });
});

export default router;
