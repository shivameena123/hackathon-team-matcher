import { writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildMatches } from "../src/services/matchingService.js";
import { matchingWeights } from "../src/config/matching.js";
import { evaluateRanking } from "../src/services/matchingMetrics.js";
import { evaluationScenarios } from "./evaluationScenarios.js";

const here = dirname(fileURLToPath(import.meta.url));
const outputPath = resolve(here, "../../docs/evaluation-results.md");
const variants = [
  ["Current 60/20/20", { ...matchingWeights }],
  ["Coverage 100/0/0", { ...matchingWeights, coverage: 1, interests: 0, experience: 0 }],
  ["Balanced 34/33/33", { ...matchingWeights, coverage: 0.34, interests: 0.33, experience: 0.33 }],
  ["Interest + experience 0/50/50", { ...matchingWeights, coverage: 0, interests: 0.5, experience: 0.5 }],
];

function evaluateScenario(scenario, weights) {
  const leaders = new Set([String(scenario.team.leaderId || "team-leader")]);
  const members = new Set((scenario.team.members || []).map((member) => String(member?._id ?? member)));
  const eligible = scenario.candidates.filter((candidate) => candidate.availability === "available" && !candidate.alreadyInTeam && !leaders.has(String(candidate._id)) && !members.has(String(candidate._id)));
  const result = buildMatches({ team: scenario.team, members: [], candidates: eligible, hackathon: scenario.hackathon, weights });
  const rank = result.candidates.findIndex((candidate) => candidate.studentId === scenario.expectedBest) + 1 || null;
  return { result, rank, excluded: scenario.candidates.filter((candidate) => candidate.availability !== "available" || candidate.alreadyInTeam || leaders.has(String(candidate._id)) || members.has(String(candidate._id))) };
}

const evaluated = evaluationScenarios.map((scenario) => ({ scenario, ...evaluateScenario(scenario, matchingWeights) }));
const metrics = evaluateRanking(evaluated.map(({ rank }) => ({ expectedRank: rank })));
const comparison = variants.map(([label, weights]) => {
  const rows = evaluationScenarios.map((scenario) => ({ expectedRank: evaluateScenario(scenario, weights).rank }));
  return { label, ...evaluateRanking(rows) };
});
const scenarioRows = evaluated.map(({ scenario, result, rank }) => {
  const actual = result.candidates[0]?.fullName || (result.message ? "No candidates (no requirements)" : "None");
  return { name: scenario.name, missing: result.missingSkills.join(", ") || "—", expected: scenario.candidates.find((candidate) => candidate._id === scenario.expectedBest)?.fullName || "—", actual, rank };
});
const exclusionChecks = [
  ["Busy candidate", evaluated.some(({ scenario }) => scenario.candidates.some((candidate) => candidate.availability === "busy")) && evaluated.every(({ scenario, result }) => !result.candidates.some((candidate) => scenario.candidates.find((item) => item._id === candidate.studentId)?.availability === "busy"))],
  ["Already in a team for this event", evaluated.some(({ scenario }) => scenario.candidates.some((candidate) => candidate.alreadyInTeam)) && evaluated.every(({ scenario, result }) => !result.candidates.some((candidate) => scenario.candidates.find((item) => item._id === candidate.studentId)?.alreadyInTeam))],
  ["Leader or current team member", evaluated.every(({ scenario, result }) => !result.candidates.some((candidate) => candidate.studentId === scenario.team.leaderId || (scenario.team.members || []).some((member) => String(member?._id ?? member) === candidate.studentId)))],
];

const md = [
  "# HackMatch Matching Engine Evaluation", "",
  "These results use the matching service's pure scoring and ranking functions with in-memory sample data. No database connection or write is used.", "",
  "## Scenario results", "",
  "| Scenario | Missing skills | Expected top candidate | Actual top candidate | Expected candidate rank | Result |",
  "|---|---|---|---|---:|---|",
  ...scenarioRows.map((row) => `| ${row.name} | ${row.missing} | ${row.expected} | ${row.actual} | ${row.rank ?? "Not applicable"} | ${row.rank === 1 || row.name === "No requirements" ? "Pass" : "Fail"} |`), "",
  "## Overall ranking metrics", "",
  `- Top-1 accuracy: **${(metrics.top1 * 100).toFixed(1)}%**`,
  `- Top-3 accuracy: **${(metrics.top3 * 100).toFixed(1)}%**`,
  `- Average rank of expected candidate: **${metrics.averageRank?.toFixed(2) ?? "N/A"}**`, "",
  "## Candidate exclusion checks", "", "| Rule | Result |", "|---|---|",
  ...exclusionChecks.map(([name, passed]) => `| ${name} | ${passed ? "Pass" : "Fail"} |`), "",
  "## Weight comparison", "", "| Weights | Top-1 accuracy | Top-3 accuracy |", "|---|---:|---:|",
  ...comparison.map((row) => `| ${row.label} | ${(row.top1 * 100).toFixed(1)}% | ${(row.top3 * 100).toFixed(1)}% |`), "",
  "## How to read this", "",
  "Top-1 means the expected student ranked first. Top-3 means they appeared among the first three. A lower average rank is better. The weight comparison reruns the same scenarios with different emphasis on skill coverage, interests, and experience; it shows how these examples respond to those choices, not a universal proof that one set of weights is best.", "",
  "## Limits", "",
  "These scenarios are hand-made, the sample is small, and this is not a user study. Real student preferences and team outcomes may differ.", "",
].join("\n");

await writeFile(outputPath, md, "utf8");
console.log(md);
console.log(`\nSaved report: ${outputPath}`);
