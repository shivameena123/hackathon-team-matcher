import { normalizeSkill, normalizeSkills, skillComparisonKey } from "../../../shared/skills.mjs";

export function normalizedSkillKey(value) {
  return skillComparisonKey(value);
}

export function addUniqueSkill(list, value) {
  const key = skillComparisonKey(value);
  if (!key || list.some((item) => skillComparisonKey(item) === key)) return list;
  return [...list, normalizeSkill(value)];
}

export { normalizeSkill, normalizeSkills };
