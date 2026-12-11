import { Router } from "express";
import mongoose from "mongoose";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import Hackathon from "../models/Hackathon.js";
import Student from "../models/Student.js";
import Team from "../models/Team.js";
import Rating from "../models/Rating.js";
import JoinRequest from "../models/JoinRequest.js";
import { requireAuth } from "../middleware/auth.js";
import { cleanSkillLabels, normalizeSkills, skillComparisonKey } from "../utils/skills.js";
import { analyzeProjectRequirements, isAIEnabled } from "../services/aiExtractor.js";
import { suggestRequirementsFromKeywords } from "../services/requirementKeywords.js";
import { buildMatches, collectTakenStudentIds, membersForMatching, rankCandidates } from "../services/matchingService.js";
import { matchingWeights } from "../config/matching.js";
import { eventCompatibility } from "../services/eventCompatibility.js";
import { findStudentTeamForSlot, problemStatementValidationError, studentHasTeamForSlot } from "../services/teamSlots.js";
import { allowedProjectRoles } from "../utils/profileOptions.js";

const router = Router();
const requirementLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (request) => request.user?._id ? String(request.user._id) : ipKeyGenerator(request.ip),
  message: { message: "Too many suggestion requests. Please try again in 15 minutes." },
});
const matchingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (request) => request.user?._id ? String(request.user._id) : ipKeyGenerator(request.ip),
  message: { message: "Too many matching requests. Please try again in 15 minutes." },
});
const allowedRoles = new Set(allowedProjectRoles);
const validId = (id) => /^[a-f\d]{24}$/i.test(String(id || ""));
const sameId = (a, b) => String(a?._id ?? a) === String(b?._id ?? b);
const todayUtc = () => { const date = new Date(); date.setUTCHours(0, 0, 0, 0); return date; };
const membersFor = (team) => {
  const members = Array.isArray(team.members) ? [...team.members] : [];
  if (team.leaderId && !members.some((memberId) => sameId(memberId, team.leaderId))) members.unshift(team.leaderId);
  return members;
};
const teamStatus = (team) => team.status === "closed" ? "closed" : membersFor(team).length >= team.maxSize ? "full" : "open";
const safeProjectLink = (value) => {
  if (typeof value !== "string" || !/^https?:\/\//i.test(value)) return "";
  try { const url = new URL(value); return /^https?:$/.test(url.protocol) && url.hostname ? value : ""; }
  catch { return ""; }
};
const safeHttpsLink = (value) => {
  if (typeof value !== "string" || !/^https:\/\//i.test(value)) return "";
  try { const url = new URL(value); return url.protocol === "https:" && url.hostname && !url.username && !url.password ? value : ""; }
  catch { return ""; }
};

function coverageFor(team, students) {
  const required = normalizeSkills(team.requiredSkills);
  const availableKeys = new Set(students.flatMap((student) => normalizeSkills(student.skills).map(skillComparisonKey)));
  const available = required.filter((skill) => availableKeys.has(skillComparisonKey(skill)));
  return { required, available, missing: required.filter((skill) => !availableKeys.has(skillComparisonKey(skill))) };
}

async function getMembers(team) {
  const studentIds = membersFor(team);
  if (!studentIds.length) return [];
  return Student.find({ _id: { $in: studentIds } }).select("fullName year branch skills availability email").lean();
}

async function teamDetail(team, includeMemberEmails = false, viewer = null) {
  const [hackathon, students] = await Promise.all([
    Hackathon.findById(team.eventId).select("name startDate endDate mode location city state country status teamSizeMin teamSizeMax problemStatements").lean(),
    getMembers(team),
  ]);
  const members = membersFor(team).map((memberId) => students.find((student) => sameId(student._id, memberId))).filter(Boolean);
  const leader = members.find((member) => sameId(member._id, team.leaderId));
  let viewerState = null;
  if (viewer) {
    const isMember = membersFor(team).some((memberId) => sameId(memberId, viewer._id));
    const [pendingRequest, eventTeams] = await Promise.all([
      JoinRequest.findOne({ teamId: team._id, studentId: viewer._id, status: "pending", expiresAt: { $gt: new Date() } }).select("_id").lean(),
      Team.find({ eventId: team.eventId }).select("_id eventId problemStatementId leaderId members").lean(),
    ]);
    const hasTeamForProblem = studentHasTeamForSlot(viewer._id, team, eventTeams);
    viewerState = {
      isMember,
      requestStatus: pendingRequest ? "pending" : "none",
      requestId: pendingRequest ? String(pendingRequest._id) : null,
      myTeamForEvent: hasTeamForProblem && !isMember,
      myTeamForProblem: hasTeamForProblem && !isMember,
      availability: viewer.availability || null,
      isStudent: viewer.role === "student",
      eventEnded: Boolean(hackathon?.endDate && new Date(hackathon.endDate) < new Date()),
    };
  }
  const selectedProblem = (hackathon?.problemStatements || []).find((problem) => sameId(problem._id, team.problemStatementId));
  return {
    team: {
      id: String(team._id), name: team.name || team.projectName || "Hackathon team",
      projectDescription: team.projectDescription || "", requiredSkills: normalizeSkills(team.requiredSkills),
      maxSize: team.maxSize, memberCount: members.length, lookingForMembers: team.lookingForMembers,
      status: teamStatus(team), createdAt: team.createdAt,
      leader: leader ? { id: String(leader._id), fullName: leader.fullName, year: leader.year } : null,
      members: members.map(({ _id, fullName, year, branch, skills, availability, email }) => ({ id: String(_id), fullName, year, branch: branch || "", skills: normalizeSkills(skills), availability, ...(includeMemberEmails ? { email } : {}) })),
      hackathon: hackathon ? { id: String(hackathon._id), title: hackathon.name, startDate: hackathon.startDate, endDate: hackathon.endDate, mode: hackathon.mode, location: hackathon.location || "", city: hackathon.city || "", state: hackathon.state || "", country: hackathon.country || "" } : null,
      problemStatement: selectedProblem ? { id: String(selectedProblem._id), title: selectedProblem.title, description: selectedProblem.description || "", suggestedSkills: normalizeSkills(selectedProblem.suggestedSkills) } : null,
      skillCoverage: coverageFor(team, members),
      ...(viewerState ? { viewer: viewerState } : {}),
    },
  };
}

function cleanSuggestionResults(result, currentSkills) {
  const currentKeys = new Set(cleanSkillLabels(currentSkills).map(skillComparisonKey));
  const seenSkills = new Set();
  const skills = [];
  for (const item of Array.isArray(result?.skills) ? result.skills : []) {
    if (typeof item?.name !== "string" || !item.name.trim()) continue;
    const name = cleanSkillLabels([item.name])[0];
    const key = skillComparisonKey(name);
    if (!key || seenSkills.has(key)) continue;
    seenSkills.add(key);
    const reason = typeof item.reason === "string" && item.reason.trim() ? item.reason.trim().slice(0, 119) : "Suggested based on the project description.";
    skills.push({ name, reason, alreadyAdded: currentKeys.has(key) });
    if (skills.length === 12) break;
  }

  const seenRoles = new Set();
  const roles = [];
  for (const item of Array.isArray(result?.roles) ? result.roles : []) {
    if (typeof item?.name !== "string") continue;
    const role = [...allowedRoles].find((allowed) => allowed.toLowerCase() === item.name.trim().toLowerCase());
    if (!role || seenRoles.has(role)) continue;
    seenRoles.add(role);
    const reason = typeof item.reason === "string" && item.reason.trim() ? item.reason.trim().slice(0, 119) : "This role may help build the project.";
    roles.push({ name: role, reason });
    if (roles.length === 6) break;
  }
  return { skills, roles };
}

function cleanText(value, max, label, required = false) {
  if (typeof value !== "string") throw Object.assign(new Error(`${label} must be text.`), { status: 400 });
  const text = value.trim();
  if (required && !text) throw Object.assign(new Error(`${label} is required.`), { status: 400 });
  if (text.length > max) throw Object.assign(new Error(`${label} must be ${max} characters or fewer.`), { status: 400 });
  return text;
}

router.post("/analyze-requirements", requireAuth, requirementLimiter, async (request, response) => {
  const body = request.body || {};
  let description;
  try {
    description = body.projectDescription === undefined || body.projectDescription === null ? "" : cleanText(body.projectDescription, 3000, "Project description");
  } catch (error) {
    return response.status(400).json({ message: error.message });
  }
  if (body.currentSkills !== undefined && (!Array.isArray(body.currentSkills) || body.currentSkills.some((skill) => typeof skill !== "string") || body.currentSkills.length > 50)) {
    return response.status(400).json({ message: "Current skills must be a list of up to 50 text values." });
  }
  const currentSkills = body.currentSkills || [];
  if (body.eventId !== undefined && body.eventId !== "" && !validId(body.eventId)) return response.status(400).json({ message: "Choose a valid hackathon." });
  if (body.problemStatementId !== undefined && body.problemStatementId !== "" && !validId(body.problemStatementId)) return response.status(400).json({ message: "Choose a valid problem statement." });
  if (body.problemStatementId && !body.eventId) return response.status(400).json({ message: "Choose a hackathon before choosing a problem statement." });
  const context = {};
  let problemStatement = null;
  if (body.eventId) {
    try {
      const event = await Hackathon.findOne({ _id: body.eventId, status: "approved" }).select("name themes requiredSkills problemStatements").lean();
      if (!event) return response.status(400).json({ message: "Choose an approved hackathon." });
      context.hackathon = { name: event.name, themes: event.themes || [], requiredSkills: normalizeSkills(event.requiredSkills) };
      if (body.problemStatementId) {
        problemStatement = (event.problemStatements || []).find((item) => sameId(item._id, body.problemStatementId));
        if (!problemStatement) return response.status(400).json({ message: "Choose a problem statement from this hackathon." });
        context.problemStatement = { title: problemStatement.title, description: problemStatement.description || "", suggestedSkills: normalizeSkills(problemStatement.suggestedSkills) };
      }
    } catch {
      return response.status(400).json({ message: "Could not load that hackathon. Please choose it again." });
    }
  }

  const problemText = problemStatement ? [problemStatement.title, problemStatement.description].filter(Boolean).join(" ") : "";
  const combinedDescription = [problemText, description].filter(Boolean).join("\n");
  if (combinedDescription.trim().length < 20) return response.status(400).json({ message: "Add at least 20 characters across the problem statement and project description." });
  if (problemStatement) context.untrustedProblemStatement = { title: problemStatement.title, description: problemStatement.description || "" };

  const withProblemSkills = (suggestions) => ({
    ...suggestions,
    skills: [
      ...(problemStatement?.suggestedSkills || []).map((name) => ({ name, reason: "Listed by the hackathon for this problem." })),
      ...(suggestions.skills || []),
    ],
  });
  const keywordSuggestions = () => suggestRequirementsFromKeywords(combinedDescription);

  const hasAIConfig = isAIEnabled();
  if (hasAIConfig) {
    try {
      const cleaned = cleanSuggestionResults(withProblemSkills(await analyzeProjectRequirements(combinedDescription, context)), currentSkills);
      if (cleaned.skills.length || cleaned.roles.length) return response.json({ source: "ai", ...cleaned, aiEnabled: true });
    } catch {
      // Keep the description and provider key out of logs and use local suggestions instead.
    }
    const fallback = cleanSuggestionResults(withProblemSkills(keywordSuggestions()), currentSkills);
    return response.json({ source: "keywords", ...fallback, aiEnabled: true, notice: "AI is not available right now. These are keyword-based suggestions." });
  }

  return response.json({ source: "keywords", ...cleanSuggestionResults(withProblemSkills(keywordSuggestions()), currentSkills), aiEnabled: false, notice: "These are keyword-based suggestions, not AI. Please review them before saving." });
});

router.post("/", requireAuth, async (request, response) => {
  if (request.user.role !== "student") return response.status(403).json({ message: "Only student accounts can create teams." });
  const { eventId } = request.body || {};
  if (!validId(eventId)) return response.status(400).json({ message: "Choose a valid hackathon." });
  try {
    const hackathon = await Hackathon.findById(eventId);
    if (!hackathon || hackathon.status !== "approved") return response.status(404).json({ message: "Approved hackathon not found." });
    if (new Date(hackathon.endDate) < todayUtc()) return response.status(400).json({ message: "This hackathon has already ended." });

    const teamName = cleanText(request.body.name, 80, "Team name", true);
    const projectDescription = cleanText(request.body.projectDescription || "", 1000, "Project description");
    const rawSkills = request.body.requiredSkills ?? [];
    if (!Array.isArray(rawSkills) || rawSkills.some((skill) => typeof skill !== "string")) return response.status(400).json({ message: "Required skills must be a list of text values." });
    const requiredSkills = cleanSkillLabels(rawSkills);
    if (requiredSkills.length > 20) return response.status(400).json({ message: "Add no more than 20 required skills." });
    const maxSize = Number(request.body.maxSize);
    const eventMin = Number(hackathon.teamSizeMin) || 2;
    const minSize = eventMin === 1 ? 1 : Math.max(2, eventMin);
    const maxAllowed = Math.min(10, Number(hackathon.teamSizeMax) || 10);
    if (!Number.isInteger(maxSize) || maxSize < minSize || maxSize > maxAllowed) return response.status(400).json({ message: `Team size must be between ${minSize} and ${maxAllowed} for this hackathon.` });
    if (typeof request.body.lookingForMembers !== "boolean") return response.status(400).json({ message: "Choose whether your team is looking for members." });

    const problemStatementId = request.body.problemStatementId || null;
    const slotError = problemStatementValidationError(hackathon, problemStatementId);
    if (slotError) return response.status(400).json({ message: slotError });
    const existing = await findStudentTeamForSlot(request.user._id, { eventId, problemStatementId }, Team);
    if (existing) return response.status(409).json({ message: `You already belong to “${existing.name || existing.projectName || "another team"}” for this hackathon.`, teamId: String(existing._id) });
    const team = await Team.create({
      eventId, problemStatementId, name: teamName, projectDescription, requiredSkills, maxSize,
      lookingForMembers: request.body.lookingForMembers,
      // Identity, membership and state always come from the signed-in account/server.
      leaderId: request.user._id, members: [request.user._id], status: "recruiting",
    });
    return response.status(201).json(await teamDetail(team, true));
  } catch (error) {
    if (error?.code === 11000) {
      const existing = await findStudentTeamForSlot(request.user._id, { eventId, problemStatementId: request.body.problemStatementId || null }, Team);
      return response.status(409).json({ message: `You already belong to “${existing?.name || "another team"}” for this hackathon.`, teamId: existing ? String(existing._id) : undefined });
    }
    if (error.status === 400 || error.name === "ValidationError") return response.status(400).json({ message: error.message || "Check the team details." });
    return response.status(500).json({ message: "Could not create the team." });
  }
});

router.get("/mine", requireAuth, async (request, response) => {
  try {
    const teams = await Team.find({ $or: [{ leaderId: request.user._id }, { members: request.user._id }] }).sort({ createdAt: -1 }).lean();
    const items = await Promise.all(teams.map(async (team) => {
      const [hackathon, students] = await Promise.all([Hackathon.findById(team.eventId).select("name problemStatements").lean(), getMembers(team)]);
      const problem = (hackathon?.problemStatements || []).find((item) => sameId(item._id, team.problemStatementId));
      return { id: String(team._id), name: team.name || team.projectName || "Hackathon team", hackathon: hackathon ? { id: String(hackathon._id), title: hackathon.name } : null, problemStatement: problem ? { id: String(problem._id), title: problem.title } : null, memberCount: team.members?.length || 0, maxSize: team.maxSize, status: teamStatus(team), lookingForMembers: team.lookingForMembers, skillCoverage: coverageFor(team, students) };
    }));
    return response.json({ items });
  } catch { return response.status(500).json({ message: "Could not load your teams." }); }
});

router.get("/:id/matches", requireAuth, matchingLimiter, async (request, response) => {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Team not found." });
  try {
    const team = await Team.findById(request.params.id).lean();
    if (!team) return response.status(404).json({ message: "Team not found." });
    if (!sameId(team.leaderId, request.user._id)) return response.status(403).json({ message: "Only the team leader can view matches." });

    const members = membersForMatching(team);
    const maxSize = Number(team.maxSize) || 4;
    if (team.status !== "recruiting" || members.length >= maxSize) return response.status(400).json({ message: "This team is full or closed." });
    if (!normalizeSkills(team.requiredSkills).length) {
      return response.json(buildMatches({ team }));
    }

    const [eventTeams, currentMembers, hackathon] = await Promise.all([
      Team.find({ eventId: team.eventId }).select("eventId problemStatementId leaderId members").lean(),
      Student.find({ _id: { $in: members } }).select("skills").lean(),
      Hackathon.findById(team.eventId).select("name themes mode location city state country").lean(),
    ]);
    const takenStudentIds = collectTakenStudentIds(eventTeams, team);
    const candidates = await Student.find({
      _id: { $nin: takenStudentIds },
      availability: "available",
      role: { $ne: "admin" },
    }).select("fullName year branch college homeCity homeState country skills interests availability participationModes travelPreference canContributeToCosts projects.technologies projects.contribution").lean();

    const base = buildMatches({ team, members: currentMembers, candidates: [], hackathon });
    if (!base.missingSkills.length || base.message) return response.json({ ...base, meta: { page: 1, limit: 20, total: 0, hasMore: false } });
    const ranked = rankCandidates(candidates, base.missingSkills, hackathon, { ...matchingWeights, maxResults: candidates.length || 1 });
    const ids = ranked.map((candidate) => candidate.studentId);
    const ratings = ids.length ? await Rating.aggregate([{ $match: { toStudentId: { $in: ids.map((id) => new mongoose.Types.ObjectId(id)) } } }, { $group: { _id: "$toStudentId", average: { $avg: "$score" }, count: { $sum: 1 } } }]) : [];
    const ratingsById = new Map(ratings.map((rating) => [String(rating._id), rating]));
    const studentById = new Map(candidates.map((student) => [String(student._id), student]));
    const queryText = (value) => typeof value === "string" ? value.trim().slice(0, 100).toLocaleLowerCase() : "";
    const q = queryText(request.query.q); const skillKey = request.query.skill ? skillComparisonKey(String(request.query.skill)) : "";
    const city = queryText(request.query.city); const state = queryText(request.query.state); const college = queryText(request.query.college); const branch = queryText(request.query.branch);
    const year = queryText(request.query.year); const mode = queryText(request.query.mode); const sort = queryText(request.query.sort) || "best match";
    if (mode && !["online", "in-person", "hybrid"].includes(mode)) return response.status(400).json({ message: "Choose a valid participation mode." });
    if (sort !== "best match" && !["best", "rating", "name", "best-match"].includes(sort)) return response.status(400).json({ message: "Choose Best match, Rating, or Name sorting." });
    const travelFilter = request.query.travel === "all" ? false : request.query.travel === "true" || request.query.travel === "attendable" || (!request.query.travel && ["in-person", "hybrid"].includes(hackathon?.mode));
    const canContribute = request.query.canContribute === "true";
    const minRating = Math.min(5, Math.max(0, Number(request.query.minRating) || 0));
    let filtered = ranked.map((candidate) => {
      const student = studentById.get(candidate.studentId); const rating = ratingsById.get(candidate.studentId); const visible = (rating?.count || 0) >= 3;
      const ratingSummary = { average: visible ? Math.round(rating.average * 10) / 10 : null, count: rating?.count || 0, visible };
      return { ...candidate, eventCompatibility: eventCompatibility(student, hackathon), ratingSummary };
    }).filter((candidate) => {
      const student = studentById.get(candidate.studentId); const rating = candidate.ratingSummary;
      return (!q || candidate.fullName.toLocaleLowerCase().includes(q))
        && (!skillKey || normalizeSkills(student.skills).some((item) => skillComparisonKey(item) === skillKey))
        && (!city || String(student.homeCity || "").toLocaleLowerCase().includes(city))
        && (!state || String(student.homeState || "").toLocaleLowerCase().includes(state))
        && (!college || String(student.college || "").toLocaleLowerCase().includes(college))
        && (!branch || String(student.branch || "").toLocaleLowerCase().includes(branch))
        && (!year || String(student.year || "").toLocaleLowerCase() === year)
        && (!mode || (student.participationModes || []).includes(mode))
        && (!travelFilter || candidate.eventCompatibility.status !== "cannot_travel")
        && (!canContribute || candidate.eventCompatibility.canShareCosts)
        && (!minRating || (rating.visible && rating.average >= minRating));
    });
    if (sort === "rating") filtered.sort((a, b) => Number(b.ratingSummary.visible) - Number(a.ratingSummary.visible) || (b.ratingSummary.average || 0) - (a.ratingSummary.average || 0) || b.score - a.score);
    else if (sort === "name") filtered.sort((a, b) => a.fullName.localeCompare(b.fullName, undefined, { sensitivity: "base" }));
    const page = Math.max(1, Number.parseInt(request.query.page, 10) || 1);
    const limit = Math.min(20, Math.max(1, Number.parseInt(request.query.limit, 10) || 10));
    const total = filtered.length; const pageItems = filtered.slice((page - 1) * limit, page * limit);
    return response.json({ ...base, candidates: pageItems, meta: { page, limit, total, hasMore: page * limit < total } });
  } catch {
    return response.status(500).json({ message: "Could not find teammates for this team." });
  }
});

router.get("/:id/candidates/:studentId", requireAuth, matchingLimiter, async (request, response) => {
  if (!validId(request.params.id) || !validId(request.params.studentId)) return response.status(404).json({ message: "Team or student not found." });
  try {
    const team = await Team.findById(request.params.id).lean();
    if (!team) return response.status(404).json({ message: "Team not found." });
    if (!sameId(team.leaderId, request.user._id)) return response.status(403).json({ message: "Only the team leader can preview candidates." });

    const currentMembers = membersForMatching(team);
    const maxSize = Number(team.maxSize) || 4;
    if (team.status !== "recruiting" || currentMembers.length >= maxSize) return response.status(400).json({ message: "This team is full or closed." });

    const eventTeams = await Team.find({ eventId: team.eventId }).select("eventId problemStatementId leaderId members").lean();
    const takenStudentIds = collectTakenStudentIds(eventTeams, team);
    const student = await Student.findOne({
      $and: [
        { _id: request.params.studentId },
        { _id: { $nin: takenStudentIds } },
      ],
      availability: "available",
      role: { $ne: "admin" },
    }).select("fullName year branch college homeCity homeState country bio linkedinUrl preferredRoles availability skills interests projects.title projects.technologies projects.contribution projects.url projects.demoLink").lean();
    if (!student) return response.status(404).json({ message: "Eligible student not found." });

    const [ratingSummary] = await Rating.aggregate([
      { $match: { toStudentId: student._id } },
      { $group: { _id: null, average: { $avg: "$score" }, count: { $sum: 1 } } },
    ]);
    const ratingCount = ratingSummary?.count || 0;
    const visibleRatings = ratingCount >= 3;
    return response.json({
      student: {
        studentId: String(student._id),
        fullName: student.fullName,
        year: student.year,
        branch: student.branch || "",
        college: student.college || "",
        homeCity: student.homeCity || "",
        homeState: student.homeState || "",
        country: student.country || "",
        bio: student.bio || "",
        preferredRoles: (student.preferredRoles || []).slice(0, 6),
        linkedinUrl: safeHttpsLink(student.linkedinUrl),
        availability: student.availability,
        skills: normalizeSkills(student.skills),
        interests: student.interests || [],
        projects: (student.projects || []).map((project) => ({
          title: project.title,
          technologies: normalizeSkills(project.technologies),
          contribution: project.contribution || "",
          url: safeProjectLink(project.url),
          demoLink: safeProjectLink(project.demoLink),
        })),
        ratingSummary: { average: visibleRatings ? Math.round(ratingSummary.average * 10) / 10 : null, count: ratingCount, visible: visibleRatings },
      },
    });
  } catch {
    return response.status(500).json({ message: "Could not load this candidate preview." });
  }
});

router.get("/:id", requireAuth, async (request, response) => {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Team not found." });
  try {
    const team = await Team.findById(request.params.id).lean();
    if (!team) return response.status(404).json({ message: "Team not found." });
    const isMember = membersFor(team).some((memberId) => sameId(memberId, request.user._id));
    return response.json(await teamDetail(team, isMember, request.user));
  } catch { return response.status(500).json({ message: "Could not load this team." }); }
});

router.put("/:id", requireAuth, async (request, response) => {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Team not found." });
  try {
    const team = await Team.findById(request.params.id);
    if (!team) return response.status(404).json({ message: "Team not found." });
    if (!sameId(team.leaderId, request.user._id)) return response.status(403).json({ message: "Only the team leader can update this team." });
    const body = request.body || {};
    const update = {};
    if (body.name !== undefined) update.name = cleanText(body.name, 80, "Team name", true);
    if (body.projectDescription !== undefined) update.projectDescription = cleanText(body.projectDescription, 1000, "Project description");
    if (body.requiredSkills !== undefined) {
      if (!Array.isArray(body.requiredSkills) || body.requiredSkills.some((skill) => typeof skill !== "string")) return response.status(400).json({ message: "Required skills must be a list of text values." });
      update.requiredSkills = cleanSkillLabels(body.requiredSkills);
      if (update.requiredSkills.length > 20) return response.status(400).json({ message: "Add no more than 20 required skills." });
    }
    if (body.lookingForMembers !== undefined) {
      if (typeof body.lookingForMembers !== "boolean") return response.status(400).json({ message: "Choose whether your team is looking for members." });
      update.lookingForMembers = body.lookingForMembers;
    }
    const currentMembers = membersFor(team);
    if (body.maxSize !== undefined) {
      const size = Number(body.maxSize);
      if (!Number.isInteger(size) || size < currentMembers.length || size < 1 || size > 10) return response.status(400).json({ message: `Team size must be from ${currentMembers.length} to 10 and cannot be below the current member count.` });
      const event = await Hackathon.findById(team.eventId);
      if (event && (size < event.teamSizeMin || size > event.teamSizeMax)) return response.status(400).json({ message: `Team size must be between ${event.teamSizeMin} and ${event.teamSizeMax} for this hackathon.` });
      update.maxSize = size;
    }
    team.members = currentMembers;
    Object.assign(team, update);
    if (currentMembers.length >= team.maxSize) team.status = "full";
    else if (team.status !== "closed") team.status = "recruiting";
    await team.save();
    return response.json(await teamDetail(team, true, request.user));
  } catch (error) {
    if (error.status === 400 || error.name === "ValidationError") return response.status(400).json({ message: error.message || "Check the team details." });
    return response.status(500).json({ message: "Could not update this team." });
  }
});

router.delete("/:id", requireAuth, async (request, response) => {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Team not found." });
  try {
    const team = await Team.findById(request.params.id);
    if (!team) return response.status(404).json({ message: "Team not found." });
    if (!sameId(team.leaderId, request.user._id)) return response.status(403).json({ message: "Only the team leader can delete this team." });
    if (membersFor(team).length > 1) return response.status(409).json({ message: "This team has other members. Remove them before deleting the team." });
    await team.deleteOne();
    return response.json({ message: "Team deleted." });
  } catch { return response.status(500).json({ message: "Could not delete this team." }); }
});

export default router;
