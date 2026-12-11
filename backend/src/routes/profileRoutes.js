import { Router } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import Student from "../models/Student.js";
import Team from "../models/Team.js";
import Rating from "../models/Rating.js";
import { requireAuth } from "../middleware/auth.js";
import { normalizeSkills } from "../utils/skills.js";
import { allowedProjectRoles } from "../utils/profileOptions.js";

const router = Router();
const publicProfileLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: "draft-8", legacyHeaders: false, keyGenerator: (request) => request.user?._id ? String(request.user._id) : ipKeyGenerator(request.ip) });
const cleanText = (value) => value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();

class FieldError extends Error {
  constructor(field, message) { super(message); this.field = field; }
}

function readText(value, field, maxLength, { required = false } = {}) {
  if (typeof value !== "string") throw new FieldError(field, "Enter text for this field.");
  const text = cleanText(value);
  if (required && !text) throw new FieldError(field, "This field is required.");
  if (text.length > maxLength) throw new FieldError(field, `Use ${maxLength} characters or fewer.`);
  return text;
}

function readList(value, field, maxItems, { skills = false } = {}) {
  if (!Array.isArray(value)) throw new FieldError(field, "Choose a list of items.");
  if (value.length > maxItems) throw new FieldError(field, `Add no more than ${maxItems} items.`);
  for (const item of value) {
    if (typeof item !== "string") throw new FieldError(field, "Each item must be text.");
    if (cleanText(item).length > 80) throw new FieldError(field, "Each item must be 80 characters or fewer.");
  }
  const cleaned = value.map(cleanText);
  if (skills) return normalizeSkills(cleaned);
  const seen = new Set();
  return cleaned.filter((item) => {
    const key = item.toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function readUrl(value, field) {
  const text = value === undefined || value === null ? "" : readText(value, field, 2048);
  if (!text) return "";
  try {
    const parsed = new URL(text);
    if (!/^https?:$/.test(parsed.protocol) || !/^https?:\/\//i.test(text) || !parsed.hostname) throw new Error("invalid");
  } catch {
    throw new FieldError(field, "Enter a valid http or https link.");
  }
  return text;
}

function readHttpsUrl(value, field, maxLength = 200) {
  const text = value === undefined || value === null ? "" : readText(value, field, maxLength);
  if (!text) return "";
  try {
    const parsed = new URL(text);
    if (parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password) throw new Error("invalid");
  } catch {
    throw new FieldError(field, "Enter a valid HTTPS link.");
  }
  return text;
}

const roleAliases = new Map([["ml", "ML/AI"], ["data science", "Data"]]);
function readPreferredRoles(value) {
  const roles = readList(value, "preferredRoles", 6);
  const mapped = roles.map((role) => roleAliases.get(role.toLowerCase()) || role);
  const invalid = mapped.find((role) => !allowedProjectRoles.includes(role));
  if (invalid) throw new FieldError("preferredRoles", `Choose roles from the approved list. “${invalid}” is not available.`);
  return [...new Set(mapped)];
}

function readProjects(value) {
  if (!Array.isArray(value)) throw new FieldError("projects", "Choose a list of projects.");
  if (value.length > 10) throw new FieldError("projects", "Add no more than 10 projects.");
  return value.map((project, index) => {
    const prefix = `projects.${index}`;
    if (!project || typeof project !== "object" || Array.isArray(project)) throw new FieldError("projects", "Each project must be an object.");
    const title = readText(project.title, `${prefix}.title`, 100, { required: true });
    const description = project.description === undefined ? "" : readText(project.description, `${prefix}.description`, 500);
    const contributionInput = project.myContribution ?? "";
    const contribution = readText(contributionInput, `${prefix}.myContribution`, 300);
    const technologies = readList(project.technologies ?? [], `${prefix}.technologies`, 15, { skills: true });
    const url = readUrl(project.githubLink, `${prefix}.githubLink`);
    const demoLink = readUrl(project.demoLink, `${prefix}.demoLink`);
    return { title, description, technologies, contribution, url, demoLink };
  });
}

function safeStoredUrl(value) {
  if (typeof value !== "string" || !/^https?:\/\//i.test(value)) return "";
  try {
    const parsed = new URL(value);
    return /^https?:$/.test(parsed.protocol) && parsed.hostname ? value : "";
  } catch { return ""; }
}

function safePublicHttpsUrl(value) {
  if (typeof value !== "string" || !/^https:\/\//i.test(value)) return "";
  try { const parsed = new URL(value); return parsed.protocol === "https:" && parsed.hostname && !parsed.username && !parsed.password ? value : ""; }
  catch { return ""; }
}

function projectView(project) {
  return {
    id: project._id ? String(project._id) : undefined,
    title: project.title,
    description: project.description || "",
    technologies: normalizeSkills(project.technologies),
    myContribution: project.contribution || "",
    githubLink: safeStoredUrl(project.url),
    demoLink: safeStoredUrl(project.demoLink),
  };
}

function profileView(student, { includeEmail = false } = {}) {
  const view = {
    id: String(student._id),
    name: student.fullName,
    collegeYear: student.year ?? "",
    college: student.college || "",
    branch: student.branch || "",
    bio: student.bio || "",
    homeCity: student.homeCity || "",
    homeState: student.homeState || "",
    country: student.country || "",
    linkedinUrl: safeStoredUrl(student.linkedinUrl),
    skills: normalizeSkills(student.skills),
    interests: student.interests || [],
    availability: student.availability === "busy" ? "busy" : "available",
    preferredRoles: (student.preferredRoles || []).map((role) => roleAliases.get(String(role).toLowerCase()) || role).filter((role) => allowedProjectRoles.includes(role)).slice(0, 6),
    participationModes: (student.participationModes || []).filter((mode) => ["online", "in-person", "hybrid"].includes(mode)),
    travelPreference: ["local", "state", "country", "international"].includes(student.travelPreference) ? student.travelPreference : "",
    preferredLocations: (student.preferredLocations || []).filter((location) => typeof location === "string").slice(0, 10),
    canContributeToCosts: Boolean(student.canContributeToCosts),
    projects: (student.projects || []).map(projectView),
  };
  if (includeEmail) view.email = student.email;
  return view;
}

function publicProfileView(student, ratingSummary, includeEmail) {
  return {
    id: String(student._id),
    fullName: student.fullName,
    year: student.year ?? null,
    branch: student.branch || "",
    college: student.college || "",
    homeCity: student.homeCity || "",
    homeState: student.homeState || "",
    country: student.country || "",
    bio: student.bio || "",
    skills: normalizeSkills(student.skills),
    interests: student.interests || [],
    preferredRoles: (student.preferredRoles || []).map((role) => roleAliases.get(String(role).toLowerCase()) || role).filter((role) => allowedProjectRoles.includes(role)).slice(0, 6),
    participationModes: (student.participationModes || []).filter((mode) => ["online", "in-person", "hybrid"].includes(mode)),
    travelPreference: ["local", "state", "country", "international"].includes(student.travelPreference) ? student.travelPreference : "",
    preferredLocations: (student.preferredLocations || []).filter((location) => typeof location === "string").slice(0, 10),
    canContributeToCosts: Boolean(student.canContributeToCosts),
    availability: student.availability === "busy" ? "busy" : "available",
    githubLink: (student.projects || []).map((project) => safePublicHttpsUrl(project.url)).find(Boolean) || "",
    linkedinUrl: safePublicHttpsUrl(student.linkedinUrl),
    projects: (student.projects || []).map((project) => ({ title: project.title, technologies: normalizeSkills(project.technologies), contribution: project.contribution || "", url: safePublicHttpsUrl(project.url), demoLink: safePublicHttpsUrl(project.demoLink) })),
    ratingSummary,
    ...(includeEmail ? { email: student.email } : {}),
  };
}

router.get("/profile", requireAuth, (request, response) => {
  response.json({ profile: profileView(request.user, { includeEmail: true }) });
});

router.put("/profile", requireAuth, async (request, response) => {
  const body = request.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return response.status(400).json({ message: "Send profile information as an object.", field: "profile" });
  }
  const student = request.user;
  try {
    student.fullName = readText(body.name ?? student.fullName, "name", 80, { required: true });
    if (Object.hasOwn(body, "collegeYear")) {
      if (body.collegeYear === "" || body.collegeYear === null) student.year = undefined;
      else {
        const year = Number(body.collegeYear);
        if (!Number.isInteger(year) || year < 1 || year > 8) throw new FieldError("collegeYear", "Choose a college year from 1 to 8.");
        student.year = year;
      }
    }
    if (Object.hasOwn(body, "branch")) student.branch = readText(body.branch, "branch", 120);
    if (Object.hasOwn(body, "college")) student.college = readText(body.college, "college", 120);
    if (Object.hasOwn(body, "homeCity")) student.homeCity = readText(body.homeCity, "homeCity", 80);
    if (Object.hasOwn(body, "homeState")) student.homeState = readText(body.homeState, "homeState", 80);
    if (Object.hasOwn(body, "country")) student.country = readText(body.country, "country", 80);
    if (Object.hasOwn(body, "bio")) student.bio = readText(body.bio, "bio", 500);
    if (Object.hasOwn(body, "linkedinUrl")) student.linkedinUrl = readHttpsUrl(body.linkedinUrl, "linkedinUrl");
    if (Object.hasOwn(body, "skills")) student.skills = readList(body.skills, "skills", 30, { skills: true });
    if (Object.hasOwn(body, "interests")) student.interests = readList(body.interests, "interests", 20);
    if (Object.hasOwn(body, "preferredRoles")) student.preferredRoles = readPreferredRoles(body.preferredRoles);
    if (Object.hasOwn(body, "participationModes")) {
      if (!Array.isArray(body.participationModes) || body.participationModes.length > 3 || body.participationModes.some((mode) => !["online", "in-person", "hybrid"].includes(mode))) throw new FieldError("participationModes", "Choose up to three valid participation modes.");
      student.participationModes = [...new Set(body.participationModes)];
    }
    if (Object.hasOwn(body, "travelPreference")) {
      if (! ["", "local", "state", "country", "international"].includes(body.travelPreference)) throw new FieldError("travelPreference", "Choose a valid travel preference.");
      student.travelPreference = body.travelPreference;
    }
    if (Object.hasOwn(body, "preferredLocations")) student.preferredLocations = readList(body.preferredLocations, "preferredLocations", 10);
    if (Object.hasOwn(body, "canContributeToCosts")) {
      if (typeof body.canContributeToCosts !== "boolean") throw new FieldError("canContributeToCosts", "Choose yes or no.");
      student.canContributeToCosts = body.canContributeToCosts;
    }
    if (Object.hasOwn(body, "availability")) {
      const availability = typeof body.availability === "string" ? cleanText(body.availability).toLowerCase() : "";
      if (!["available", "busy"].includes(availability)) throw new FieldError("availability", "Choose Available or Busy.");
      student.availability = availability;
    }
    if (Object.hasOwn(body, "projects")) student.projects = readProjects(body.projects);
    await student.save();
    return response.json({ profile: profileView(student, { includeEmail: true }) });
  } catch (error) {
    if (error instanceof FieldError) return response.status(400).json({ message: error.message, field: error.field });
    if (error?.name === "ValidationError") {
      const first = Object.values(error.errors)[0];
      return response.status(400).json({ message: first?.message || "Check the profile details and try again.", field: first?.path || "profile" });
    }
    return response.status(500).json({ message: "Could not save your profile." });
  }
});

router.get("/users/:id", requireAuth, async (request, response) => {
  if (!/^[a-f\d]{24}$/i.test(request.params.id)) return response.status(404).json({ message: "Student profile not found." });
  try {
    const student = await Student.findById(request.params.id);
    if (!student) return response.status(404).json({ message: "Student profile not found." });
    return response.json({ profile: profileView(student) });
  } catch {
    return response.status(404).json({ message: "Student profile not found." });
  }
});

router.get("/students/:id/public-profile", requireAuth, publicProfileLimiter, async (request, response) => {
  if (!/^[a-f\d]{24}$/i.test(request.params.id)) return response.status(404).json({ message: "Student profile not found." });
  try {
    const student = await Student.findById(request.params.id);
    if (!student || student.role === "admin") return response.status(404).json({ message: "Student profile not found." });
    const viewerId = request.user._id;
    const [sharedTeam, ratings] = await Promise.all([
      Team.exists({ $and: [
        { $or: [{ leaderId: viewerId }, { members: viewerId }] },
        { $or: [{ leaderId: student._id }, { members: student._id }] },
      ] }),
      Rating.aggregate([{ $match: { toStudentId: student._id } }, { $group: { _id: null, average: { $avg: "$score" }, count: { $sum: 1 } } }]),
    ]);
    const rating = ratings[0];
    const visible = (rating?.count || 0) >= 3;
    const ratingSummary = { average: visible ? Math.round(rating.average * 10) / 10 : null, count: rating?.count || 0, visible };
    return response.json({ profile: publicProfileView(student, ratingSummary, Boolean(sharedTeam)) });
  } catch {
    return response.status(404).json({ message: "Student profile not found." });
  }
});

export default router;
