const aliases = { node: "node.js", nodejs: "node.js", "node.js": "node.js", reactjs: "react", "react.js": "react", react: "react", mongo: "mongodb", mongodb: "mongodb" };

export function normalizedSkillKey(value) {
  const key = value.trim().toLowerCase().replace(/\s+/g, " ");
  return aliases[key] || key;
}

export function addUniqueSkill(list, value) {
  const label = value.trim().replace(/\s+/g, " ");
  if (!label || list.some((item) => normalizedSkillKey(item) === normalizedSkillKey(label))) return list;
  return [...list, label];
}
