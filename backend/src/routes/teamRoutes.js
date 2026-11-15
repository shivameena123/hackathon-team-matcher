import { Router } from "express";
import Hackathon from "../models/Hackathon.js";
import Student from "../models/Student.js";
import Team from "../models/Team.js";
import { requireAuth } from "../middleware/auth.js";
import { cleanSkillLabels, normalizeSkills, skillComparisonKey } from "../utils/skills.js";

const router = Router();
const validId = (id) => /^[a-f\d]{24}$/i.test(String(id || ""));
const sameId = (a, b) => String(a?._id ?? a) === String(b?._id ?? b);
const todayUtc = () => { const date = new Date(); date.setUTCHours(0, 0, 0, 0); return date; };
const membersFor = (team) => {
  const members = Array.isArray(team.members) ? [...team.members] : [];
  if (team.leaderId && !members.some((memberId) => sameId(memberId, team.leaderId))) members.unshift(team.leaderId);
  return members;
};
const teamStatus = (team) => team.status === "closed" ? "closed" : membersFor(team).length >= team.maxSize ? "full" : "open";

function coverageFor(team, students) {
  const required = normalizeSkills(team.requiredSkills);
  const availableKeys = new Set(students.flatMap((student) => normalizeSkills(student.skills).map(skillComparisonKey)));
  const available = required.filter((skill) => availableKeys.has(skillComparisonKey(skill)));
  return { required, available, missing: required.filter((skill) => !availableKeys.has(skillComparisonKey(skill))) };
}

async function getMembers(team) {
  const memberIds = membersFor(team);
  if (!memberIds.length) return [];
  return Student.find({ _id: { $in: memberIds } }).select("fullName year skills availability").lean();
}

async function teamDetail(team) {
  const [hackathon, students] = await Promise.all([
    Hackathon.findById(team.eventId).select("name startDate endDate mode status teamSizeMin teamSizeMax").lean(),
    getMembers(team),
  ]);
  const members = membersFor(team).map((memberId) => students.find((student) => sameId(student._id, memberId))).filter(Boolean);
  const leader = members.find((member) => sameId(member._id, team.leaderId));
  return {
    team: {
      id: String(team._id), name: team.name || team.projectName || "Hackathon team",
      projectDescription: team.projectDescription || "", requiredSkills: normalizeSkills(team.requiredSkills),
      maxSize: team.maxSize, memberCount: members.length, lookingForMembers: team.lookingForMembers,
      status: teamStatus(team), createdAt: team.createdAt,
      leader: leader ? { id: String(leader._id), fullName: leader.fullName, year: leader.year } : null,
      members: members.map(({ _id, fullName, year, skills, availability }) => ({ id: String(_id), fullName, year, skills: normalizeSkills(skills), availability })),
      hackathon: hackathon ? { id: String(hackathon._id), title: hackathon.name, startDate: hackathon.startDate, endDate: hackathon.endDate, mode: hackathon.mode } : null,
      skillCoverage: coverageFor(team, members),
    },
  };
}

function cleanText(value, max, label, required = false) {
  if (typeof value !== "string") throw Object.assign(new Error(`${label} must be text.`), { status: 400 });
  const text = value.trim();
  if (required && !text) throw Object.assign(new Error(`${label} is required.`), { status: 400 });
  if (text.length > max) throw Object.assign(new Error(`${label} must be ${max} characters or fewer.`), { status: 400 });
  return text;
}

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
    return response.status(201).json(await teamDetail(team));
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

router.get("/:id", requireAuth, async (request, response) => {
  if (!validId(request.params.id)) return response.status(404).json({ message: "Team not found." });
  try {
    const team = await Team.findById(request.params.id).lean();
    if (!team) return response.status(404).json({ message: "Team not found." });
    return response.json(await teamDetail(team));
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
    return response.json(await teamDetail(team));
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
