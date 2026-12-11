import { normalizeSkills } from "./skills.js";

export class HackathonFieldError extends Error {
  constructor(field, message) { super(message); this.field = field; }
}

export function cleanString(value, field, maxLength, { required = false, nullable = false } = {}) {
  if (nullable && (value === null || value === undefined || value === "")) return "";
  if (typeof value !== "string") throw new HackathonFieldError(field, "Enter text for this field.");
  const cleaned = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  if (required && !cleaned) throw new HackathonFieldError(field, "This field is required.");
  if (cleaned.length > maxLength) throw new HackathonFieldError(field, `Use ${maxLength} characters or fewer.`);
  return cleaned;
}

function cleanThemes(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new HackathonFieldError("themes", "Choose a list of themes.");
  if (value.length > 10) throw new HackathonFieldError("themes", "Add no more than 10 themes.");
  const result = [];
  const seen = new Set();
  for (const [index, item] of value.entries()) {
    const theme = cleanString(item, `themes.${index}`, 80);
    const key = theme.toLowerCase();
    if (theme && !seen.has(key)) { seen.add(key); result.push(theme); }
  }
  return result;
}

function cleanRequiredSkills(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new HackathonFieldError("requiredSkills", "Choose a list of required skills.");
  if (value.length > 20) throw new HackathonFieldError("requiredSkills", "Add no more than 20 required skills.");
  for (const [index, item] of value.entries()) cleanString(item, `requiredSkills.${index}`, 80);
  return normalizeSkills(value);
}

function cleanProblemStatements(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new HackathonFieldError("problemStatements", "Choose a list of problem statements.");
  if (value.length > 20) throw new HackathonFieldError("problemStatements", "Add no more than 20 problem statements.");
  const seenIds = new Set();
  return value.map((item, index) => {
    const field = `problemStatements.${index}`;
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new HackathonFieldError(field, "Enter a valid problem statement.");
    const title = cleanString(item.title, `${field}.title`, 120, { required: true });
    if (/[<>]/.test(title) || /(?:https?:\/\/|www\.)/i.test(title)) throw new HackathonFieldError(`${field}.title`, "Use plain text without HTML or links in the title.");
    const description = cleanString(item.description ?? "", `${field}.description`, 1000);
    if (/[<>]/.test(description)) throw new HackathonFieldError(`${field}.description`, "Use plain text without HTML in the description.");
    const rawSkills = item.suggestedSkills ?? [];
    if (!Array.isArray(rawSkills)) throw new HackathonFieldError(`${field}.suggestedSkills`, "Suggested skills must be a list.");
    if (rawSkills.length > 10) throw new HackathonFieldError(`${field}.suggestedSkills`, "Add no more than 10 suggested skills.");
    for (const [skillIndex, skill] of rawSkills.entries()) cleanString(skill, `${field}.suggestedSkills.${skillIndex}`, 80);
    const result = { title, description, suggestedSkills: normalizeSkills(rawSkills) };
    if (item.id !== undefined) {
      if (typeof item.id !== "string" || !/^[a-f\d]{24}$/i.test(item.id)) throw new HackathonFieldError(`${field}.id`, "Choose a valid problem statement id.");
      if (seenIds.has(item.id.toLowerCase())) throw new HackathonFieldError(`${field}.id`, "Problem statement ids must be unique.");
      seenIds.add(item.id.toLowerCase());
      result.id = item.id;
    }
    return result;
  });
}

function cleanDate(value, field, required = false) {
  if ((value === undefined || value === null || value === "") && !required) return null;
  if (typeof value !== "string" && !(value instanceof Date)) throw new HackathonFieldError(field, "Enter a valid date.");
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new HackathonFieldError(field, "Enter a valid date.");
  return date;
}

export function cleanHttpUrl(value, field = "registrationLink", { nullable = true } = {}) {
  if ((value === undefined || value === null || value === "") && nullable) return "";
  const text = cleanString(value, field, 2048);
  try {
    const parsed = new URL(text);
    if (!/^https?:$/.test(parsed.protocol) || !/^https?:\/\//i.test(text) || !parsed.hostname) throw new Error("invalid");
  } catch {
    throw new HackathonFieldError(field, "Enter a valid http or https URL.");
  }
  return text;
}

function cleanPositiveInteger(value, field) {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(number) || number < 1) throw new HackathonFieldError(field, "Enter a whole number of at least 1.");
  return number;
}

export function validateHackathonInput(input) {
  const title = cleanString(input.title, "title", 120, { required: true });
  const description = cleanString(input.description ?? "", "description", 2000);
  const organizerName = cleanString(input.organizerName ?? "", "organizerName", 120);
  const themes = cleanThemes(input.themes);
  const requiredSkills = cleanRequiredSkills(input.requiredSkills);
  const problemStatements = cleanProblemStatements(input.problemStatements);
  const requestedMode = cleanString(input.mode, "mode", 20, { required: true }).toLowerCase();
  const mode = requestedMode === "offline" || requestedMode === "in-person" ? "in-person" : requestedMode;
  if (!["online", "in-person", "hybrid"].includes(mode)) throw new HackathonFieldError("mode", "Choose online, offline, or hybrid.");
  const location = cleanString(input.location ?? "", "location", 160);
  const city = cleanString(input.city ?? "", "city", 80);
  const state = cleanString(input.state ?? "", "state", 80);
  const country = cleanString(input.country ?? "", "country", 80);
  if (mode !== "online" && !location) throw new HackathonFieldError("location", "Enter a location for offline or hybrid events.");
  const startDate = cleanDate(input.startDate, "startDate", true);
  const endDate = cleanDate(input.endDate, "endDate", true);
  if (endDate <= startDate) throw new HackathonFieldError("endDate", "The end date must be after the start date.");
  const registrationDeadline = cleanDate(input.registrationDeadline, "registrationDeadline");
  if (registrationDeadline && registrationDeadline > startDate) throw new HackathonFieldError("registrationDeadline", "The deadline must be on or before the start date.");
  const teamSizeMin = cleanPositiveInteger(input.teamSizeMin, "teamSizeMin");
  const teamSizeMax = cleanPositiveInteger(input.teamSizeMax, "teamSizeMax");
  if (teamSizeMin > teamSizeMax) throw new HackathonFieldError("teamSizeMin", "Minimum team size cannot be greater than maximum team size.");
  const registrationLink = cleanHttpUrl(input.registrationLink, "registrationLink");
  return { title, description, organizerName, themes, requiredSkills, problemStatements, mode, location, city, state, country, startDate, endDate, registrationDeadline, teamSizeMin, teamSizeMax, registrationLink };
}

function tryField(callback) { try { return callback(); } catch { return null; } }
function iso(value) { return value instanceof Date && !Number.isNaN(value.getTime()) ? value.toISOString() : null; }

export function validateExtractedHackathon(raw) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const title = tryField(() => cleanString(data.title, "title", 120, { required: true }));
  const description = data.description == null ? null : tryField(() => cleanString(data.description, "description", 2000));
  const organizerName = data.organizerName == null ? null : tryField(() => cleanString(data.organizerName, "organizerName", 120));
  const themes = data.themes == null ? null : tryField(() => cleanThemes(data.themes));
  const requiredSkills = data.requiredSkills == null ? null : tryField(() => cleanRequiredSkills(data.requiredSkills));
  const problemStatements = data.problemStatements == null ? [] : tryField(() => cleanProblemStatements(data.problemStatements)) || [];
  const rawMode = typeof data.mode === "string" ? data.mode.toLowerCase().trim() : "";
  const mode = ["online", "offline", "hybrid"].includes(rawMode) ? rawMode : null;
  const location = data.location == null ? null : tryField(() => cleanString(data.location, "location", 160));
  const city = data.city == null ? null : tryField(() => cleanString(data.city, "city", 80));
  const state = data.state == null ? null : tryField(() => cleanString(data.state, "state", 80));
  const country = data.country == null ? null : tryField(() => cleanString(data.country, "country", 80));
  const start = tryField(() => cleanDate(data.startDate, "startDate"));
  const end = tryField(() => cleanDate(data.endDate, "endDate"));
  const deadline = tryField(() => cleanDate(data.registrationDeadline, "registrationDeadline"));
  const startDate = iso(start);
  const endDate = start && end && end > start ? iso(end) : null;
  const registrationDeadline = deadline && (!start || deadline <= start) ? iso(deadline) : null;
  const teamSizeMin = tryField(() => cleanPositiveInteger(data.teamSizeMin, "teamSizeMin"));
  const teamSizeMax = tryField(() => cleanPositiveInteger(data.teamSizeMax, "teamSizeMax"));
  const validTeamSizes = teamSizeMin && teamSizeMax && teamSizeMin <= teamSizeMax;
  const registrationLink = data.registrationLink == null ? null : tryField(() => cleanHttpUrl(data.registrationLink, "registrationLink"));
  return {
    title,
    description,
    themes,
    startDate,
    endDate,
    registrationDeadline,
    mode,
    location: mode && mode !== "online" && !location ? null : location,
    city,
    state,
    country,
    teamSizeMin: validTeamSizes ? teamSizeMin : null,
    teamSizeMax: validTeamSizes ? teamSizeMax : null,
    requiredSkills,
    problemStatements,
    registrationLink,
    organizerName,
  };
}
