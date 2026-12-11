import { normalizeSkills, skillComparisonKey } from "../utils/skills.js";
import { matchingWeights } from "../config/matching.js";
import { sameSlotKey } from "./teamSlots.js";

const sameId = (left, right) => String(left?._id ?? left) === String(right?._id ?? right);
const uniqueByKey = (items) => {
  const seen = new Set();
  return items.filter((item) => {
    const key = skillComparisonKey(item);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export function membersForMatching(team) {
  const members = Array.isArray(team.members) ? [...team.members] : [];
  if (team.leaderId && !members.some((id) => sameId(id, team.leaderId))) members.unshift(team.leaderId);
  return members;
}

export function findMissingSkills(team, members = []) {
  const required = normalizeSkills(team.requiredSkills);
  const memberSkillKeys = new Set(members.flatMap((member) => normalizeSkills(member.skills).map(skillComparisonKey)));
  return required.filter((skill) => !memberSkillKeys.has(skillComparisonKey(skill)));
}

export function collectTakenStudentIds(teams = [], slotTeam = null) {
  const ids = new Set();
  for (const team of teams) {
    if (slotTeam && !sameSlotKey(team, slotTeam)) continue;
    if (team.leaderId) ids.add(String(team.leaderId?._id ?? team.leaderId));
    for (const member of Array.isArray(team.members) ? team.members : []) ids.add(String(member?._id ?? member));
  }
  ids.delete("");
  return [...ids];
}

function wholeSkillInText(text, skill) {
  if (typeof text !== "string" || !text) return false;
  const pattern = skill.trim().split(/([\s._/-]+)/).map((part) => /^[\s._/-]+$/.test(part) ? "[\\s._/-]*" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${pattern}($|[^\\p{L}\\p{N}])`, "iu").test(text);
}

function projectSkills(project) {
  return normalizeSkills(project?.technologies);
}

export function calculateCandidateScores(candidate, missingSkills, hackathon, weights = matchingWeights) {
  const missing = normalizeSkills(missingSkills);
  const candidateSkillKeys = new Set(normalizeSkills(candidate.skills).map(skillComparisonKey));
  const matchedSkills = missing.filter((skill) => candidateSkillKeys.has(skillComparisonKey(skill)));
  const interests = uniqueByKey((Array.isArray(candidate.interests) ? candidate.interests : []).filter((interest) => typeof interest === "string" && interest.trim()));
  const eventThemes = uniqueByKey([hackathon?.name, ...(Array.isArray(hackathon?.themes) ? hackathon.themes : [])].filter((value) => typeof value === "string" && value.trim()));
  const themeKeys = new Set(eventThemes.map(skillComparisonKey));
  const matchedInterests = interests.filter((interest) => themeKeys.has(skillComparisonKey(interest)));

  const experienceSkills = new Set();
  let experienceProjects = 0;
  for (const project of Array.isArray(candidate.projects) ? candidate.projects : []) {
    const technologyKeys = new Set(projectSkills(project).map(skillComparisonKey));
    const projectMatchedSkills = missing.filter((skill) => technologyKeys.has(skillComparisonKey(skill)) || wholeSkillInText(project?.contribution, skill));
    if (projectMatchedSkills.length) {
      experienceProjects += 1;
      projectMatchedSkills.forEach((skill) => experienceSkills.add(skill));
    }
  }

  const coverageScore = missing.length ? matchedSkills.length / missing.length : 0;
  const interestScore = interests.length && eventThemes.length ? Math.min(1, matchedInterests.length / interests.length) : 0;
  const experienceScore = experienceProjects === 0 ? 0 : experienceProjects === 1 ? 0.5 : experienceProjects === 2 ? 0.8 : 1;
  const finalScore = (coverageScore * weights.coverage) + (interestScore * weights.interests) + (experienceScore * weights.experience);
  const reasons = [];
  if (matchedSkills.length) reasons.push(`Covers ${matchedSkills.join(" and ")}.`);
  if (matchedInterests.length) reasons.push(`Interested in ${matchedInterests.join(" and ")}.`);
  if (experienceProjects) reasons.push(`Built ${experienceProjects} ${experienceProjects === 1 ? "project" : "projects"} using ${[...experienceSkills].join(" and ")}.`);
  if (!reasons.length && matchedInterests.length) reasons.push(`Interested in ${matchedInterests.join(" and ")}.`);

  return {
    studentId: String(candidate._id),
    fullName: candidate.fullName,
    year: candidate.year,
    branch: candidate.branch,
    score: Math.round(finalScore * 100),
    breakdown: {
      coverage: Math.round(coverageScore * 100),
      interests: Math.round(interestScore * 100),
      experience: Math.round(experienceScore * 100),
    },
    matchedSkills,
    reason: reasons.join(" "),
    matchedSkillCount: matchedSkills.length,
    rawScore: finalScore,
  };
}

export function rankCandidates(candidates, missingSkills, hackathon, weights = matchingWeights) {
  return candidates
    .map((candidate) => calculateCandidateScores(candidate, missingSkills, hackathon, weights))
    .filter((candidate) => candidate.breakdown.coverage > 0 || candidate.breakdown.interests > 0 || candidate.breakdown.experience > 0)
    .filter((candidate) => candidate.rawScore >= weights.minScore)
    .sort((left, right) => right.rawScore - left.rawScore || right.matchedSkillCount - left.matchedSkillCount || left.fullName.localeCompare(right.fullName, undefined, { sensitivity: "base" }))
    .slice(0, weights.maxResults)
    .map(({ matchedSkillCount: _matchedSkillCount, rawScore: _rawScore, ...candidate }) => candidate);
}

export function buildMatches({ team, members = [], candidates = [], hackathon, weights = matchingWeights }) {
  const missingSkills = findMissingSkills(team, members);
  if (!normalizeSkills(team.requiredSkills).length) {
    return { teamId: String(team._id), missingSkills, candidates: [], message: "Add required skills to your team to get matches." };
  }
  if (!missingSkills.length) {
    return { teamId: String(team._id), missingSkills, candidates: [], message: "All required skills are currently covered." };
  }
  return { teamId: String(team._id), missingSkills, candidates: rankCandidates(candidates, missingSkills, hackathon, weights) };
}
