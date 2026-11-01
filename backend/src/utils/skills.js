const skillAliases = new Map([
  ["node", "node.js"],
  ["nodejs", "node.js"],
  ["node.js", "node.js"],
  ["reactjs", "react"],
  ["react.js", "react"],
  ["react", "react"],
  ["mongo", "mongodb"],
  ["mongodb", "mongodb"],
]);

export function normalizeSkill(skill) {
  if (typeof skill !== "string") return "";
  const comparisonName = skill.trim().toLowerCase().replace(/\s+/g, " ");
  if (!comparisonName) return "";
  return skillAliases.get(comparisonName) || comparisonName;
}

export function normalizeSkills(skills) {
  if (!Array.isArray(skills)) return [];
  return [...new Set(skills.map(normalizeSkill).filter(Boolean))];
}

// Keep a student's first display label while using normalized names to merge aliases.
export function cleanSkillLabels(skills) {
  if (!Array.isArray(skills)) return [];
  const normalizedNames = new Set(normalizeSkills(skills));
  const labels = [];
  for (const skill of skills) {
    const label = typeof skill === "string" ? skill.trim().replace(/\s+/g, " ") : "";
    const normalized = normalizeSkill(label);
    if (!label || !normalizedNames.has(normalized)) continue;
    normalizedNames.delete(normalized);
    labels.push(label);
  }
  return labels;
}
