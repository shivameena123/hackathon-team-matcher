import { canonicalSkillAliases, skillComparisonKey } from "./skillAliases.mjs";

function titleCaseUnknown(skill) {
  const trimmed = skill.trim();
  if (/[A-Z]/.test(trimmed)) return trimmed;
  return trimmed.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

export function normalizeSkill(skill) {
  const key = skillComparisonKey(skill);
  if (!key) return "";
  return canonicalSkillAliases.get(key) || titleCaseUnknown(skill);
}

export function normalizeSkills(skills) {
  if (!Array.isArray(skills)) return [];
  const seen = new Set();
  const normalized = [];
  for (const skill of skills) {
    const key = skillComparisonKey(skill);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    normalized.push(canonicalSkillAliases.get(key) || titleCaseUnknown(skill));
  }
  return normalized;
}

export function cleanSkillLabels(skills) {
  return normalizeSkills(skills);
}

export { skillComparisonKey };
