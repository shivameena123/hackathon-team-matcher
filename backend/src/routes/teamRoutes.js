import { Router } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import Hackathon from "../models/Hackathon.js";
import Student from "../models/Student.js";
import Team from "../models/Team.js";
import Rating from "../models/Rating.js";
import JoinRequest from "../models/JoinRequest.js";
import { requireAuth } from "../middleware/auth.js";
import { cleanSkillLabels, normalizeSkills, skillComparisonKey } from "../utils/skills.js";
import { analyzeProjectRequirements } from "../services/aiExtractor.js";
import { suggestRequirementsFromKeywords } from "../services/requirementKeywords.js";
import { buildMatches, collectTakenStudentIds, membersForMatching } from "../services/matchingService.js";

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
const allowedRoles = new Set(["Frontend", "Backend", "Database", "UI/UX", "Mobile", "DevOps", "ML/AI", "Data", "Testing", "Product", "Presentation", "Hardware", "Game Dev"]);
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
    Hackathon.findById(team.eventId).select("name startDate endDate mode status teamSizeMin teamSizeMax").lean(),
    getMembers(team),
  ]);
  const members = membersFor(team).map((memberId) => students.find((student) => sameId(student._id, memberId))).filter(Boolean);
  const leader = members.find((member) => sameId(member._id, team.leaderId));
  let viewerState = null;
  if (viewer) {
    const isMember = membersFor(team).some((memberId) => sameId(memberId, viewer._id));
    const [pendingRequest, eventTeams] = await Promise.all([
      JoinRequest.findOne({ teamId: team._id, studentId: viewer._id, status: "pending", expiresAt: { $gt: new Date() } }).select("_id").lean(),
      Team.find({ eventId: team.eventId }).select("_id leaderId members").lean(),
    ]);
    const hasTeamForEvent = eventTeams.some((eventTeam) => membersFor(eventTeam).some((memberId) => sameId(memberId, viewer._id)));
    viewerState = {
      isMember,
      requestStatus: pendingRequest ? "pending" : "none",
      requestId: pendingRequest ? String(pendingRequest._id) : null,
      myTeamForEvent: hasTeamForEvent && !isMember,
      availability: viewer.availability || null,
      isStudent: viewer.role === "student",
      eventEnded: Boolean(hackathon?.endDate && new Date(hackathon.endDate) < new Date()),
    };
  }
  return {
    team: {
      id: String(team._id), name: team.name || team.projectName || "Hackathon team",
      projectDescription: team.projectDescription || "", requiredSkills: normalizeSkills(team.requiredSkills),
      maxSize: team.maxSize, memberCount: members.length, lookingForMembers: team.lookingForMembers,
      status: teamStatus(team), createdAt: team.createdAt,
      leader: leader ? { id: String(leader._id), fullName: leader.fullName, year: leader.year } : null,
      members: members.map(({ _id, fullName, year, branch, skills, availability, email }) => ({ id: String(_id), fullName, year, branch: branch || "", skills: normalizeSkills(skills), availability, ...(includeMemberEmails ? { email } : {}) })),
      hackathon: hackathon ? { id: String(hackathon._id), title: hackathon.name, startDate: hackathon.startDate, endDate: hackathon.endDate, mode: hackathon.mode } : null,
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
    description = cleanText(body.projectDescription, 3000, "Project description", true);
  } catch (error) {
    return response.status(400).json({ message: error.message });
  }
  if (description.length < 20) return response.status(400).json({ message: "Project description must be at least 20 characters." });
  if (body.currentSkills !== undefined && (!Array.isArray(body.currentSkills) || body.currentSkills.some((skill) => typeof skill !== "string") || body.currentSkills.length > 50)) {
    return response.status(400).json({ message: "Current skills must be a list of up to 50 text values." });
  }
  const currentSkills = body.currentSkills || [];
  const context = {};
  if (body.eventId && validId(body.eventId)) {
    try {
      const event = await Hackathon.findOne({ _id: body.eventId, status: "approved" }).select("name themes requiredSkills").lean();
      if (event) context.hackathon = { name: event.name, themes: event.themes || [], requiredSkills: normalizeSkills(event.requiredSkills) };
    } catch {
      // Suggestions remain usable if optional hackathon context cannot be loaded.
    }
  }

  const hasAIConfig = Boolean(process.env.AI_PROVIDER?.trim() && process.env.AI_API_KEY?.trim() && process.env.AI_MODEL?.trim());
  if (hasAIConfig) {
    try {
      const cleaned = cleanSuggestionResults(await analyzeProjectRequirements(description, context), currentSkills);
      if (cleaned.skills.length || cleaned.roles.length) return response.json({ source: "ai", ...cleaned });
    } catch {
      // Keep the description and provider key out of logs and use local suggestions instead.
    }
    const fallback = cleanSuggestionResults(suggestRequirementsFromKeywords(description), currentSkills);
    return response.json({ source: "keywords", ...fallback, notice: "AI is not available right now. These are keyword-based suggestions." });
  }

  return response.json({ source: "keywords", ...cleanSuggestionResults(suggestRequirementsFromKeywords(description), currentSkills), notice: "These are keyword-based suggestions, not AI. Please review them before saving." });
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

    const existing = await Team.findOne({ eventId, members: request.user._id });
    if (existing) return response.status(409).json({ message: `You already belong to “${existing.name || existing.projectName || "another team"}” for this hackathon.`, teamId: String(existing._id) });
    const team = await Team.create({
      eventId, name: teamName, projectDescription, requiredSkills, maxSize,
      lookingForMembers: request.body.lookingForMembers,
      // Identity, membership and state always come from the signed-in account/server.
      leaderId: request.user._id, members: [request.user._id], status: "recruiting",
    });
    return response.status(201).json(await teamDetail(team, true));
  } catch (error) {
    if (error?.code === 11000) {
      const existing = await Team.findOne({ eventId, members: request.user._id });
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
      const [hackathon, students] = await Promise.all([Hackathon.findById(team.eventId).select("name").lean(), getMembers(team)]);
      return { id: String(team._id), name: team.name || team.projectName || "Hackathon team", hackathon: hackathon ? { id: String(hackathon._id), title: hackathon.name } : null, memberCount: team.members?.length || 0, maxSize: team.maxSize, status: teamStatus(team), lookingForMembers: team.lookingForMembers, skillCoverage: coverageFor(team, students) };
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
      Team.find({ eventId: team.eventId }).select("leaderId members").lean(),
      Student.find({ _id: { $in: members } }).select("skills").lean(),
      Hackathon.findById(team.eventId).select("name themes").lean(),
    ]);
    const takenStudentIds = collectTakenStudentIds(eventTeams);
    const candidates = await Student.find({
      _id: { $nin: takenStudentIds },
      availability: "available",
      role: { $ne: "admin" },
    }).select("fullName year branch skills interests projects.technologies projects.contribution").lean();

    return response.json(buildMatches({ team, members: currentMembers, candidates, hackathon }));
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

    const eventTeams = await Team.find({ eventId: team.eventId }).select("leaderId members").lean();
    const takenStudentIds = collectTakenStudentIds(eventTeams);
    const student = await Student.findOne({
      $and: [
        { _id: request.params.studentId },
        { _id: { $nin: takenStudentIds } },
      ],
      availability: "available",
      role: { $ne: "admin" },
    }).select("fullName year branch availability skills interests projects.title projects.technologies projects.contribution projects.url projects.demoLink").lean();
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
