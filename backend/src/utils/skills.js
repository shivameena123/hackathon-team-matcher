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
