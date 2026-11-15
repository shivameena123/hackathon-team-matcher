import { Router } from "express";
import Student from "../models/Student.js";
import { requireAuth } from "../middleware/auth.js";
import { normalizeSkills } from "../utils/skills.js";

const router = Router();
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
    branch: student.branch || "",
    bio: student.bio || "",
    skills: normalizeSkills(student.skills),
    interests: student.interests || [],
    availability: student.availability === "busy" ? "busy" : "available",
    preferredRoles: student.preferredRoles || [],
    projects: (student.projects || []).map(projectView),
  };
  if (includeEmail) view.email = student.email;
  return view;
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
    if (Object.hasOwn(body, "bio")) student.bio = readText(body.bio, "bio", 300);
    if (Object.hasOwn(body, "skills")) student.skills = readList(body.skills, "skills", 30, { skills: true });
    if (Object.hasOwn(body, "interests")) student.interests = readList(body.interests, "interests", 20);
    if (Object.hasOwn(body, "preferredRoles")) student.preferredRoles = readList(body.preferredRoles, "preferredRoles", 30);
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

export default router;
