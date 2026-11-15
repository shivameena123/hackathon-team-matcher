// Keys are produced by skillComparisonKey, so punctuation and spacing variants
// belong beside their compact form only once.
export const canonicalSkillAliases = new Map([
  ["node", "Node.js"], ["nodejs", "Node.js"], ["nodejsdev", "Node.js"],
  ["react", "React"], ["reactjs", "React"],
  ["mongo", "MongoDB"], ["mongodb", "MongoDB"],
  ["express", "Express.js"], ["expressjs", "Express.js"],
  ["js", "JavaScript"], ["javascript", "JavaScript"],
  ["ts", "TypeScript"], ["typescript", "TypeScript"],
  ["nextjs", "Next.js"],
  ["vue", "Vue.js"], ["vuejs", "Vue.js"],
  ["python", "Python"], ["py", "Python"],
  ["html", "HTML"], ["html5", "HTML"],
  ["css", "CSS"], ["css3", "CSS"],
  ["sql", "SQL"], ["mysql", "MySQL"],
  ["postgres", "PostgreSQL"], ["postgresql", "PostgreSQL"],
  ["ml", "Machine Learning"], ["machinelearning", "Machine Learning"],
  ["ui", "UI/UX"], ["ux", "UI/UX"], ["uiux", "UI/UX"], ["uxui", "UI/UX"],
  ["dsa", "DSA"], ["datastructures", "DSA"],
  ["git", "Git"], ["github", "GitHub"],
]);

const compactKey = (skill) => skill.trim().toLowerCase().replace(/[\s._/-]+/g, "");
const canonicalKeyByAlias = new Map(
  [...canonicalSkillAliases].map(([alias, label]) => [alias, compactKey(label)]),
);

export function skillComparisonKey(skill) {
  if (typeof skill !== "string") return "";
  const compact = compactKey(skill);
  return canonicalKeyByAlias.get(compact) || compact;
}
