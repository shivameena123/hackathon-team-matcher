import test from "node:test";
import assert from "node:assert/strict";
import { matchingWeights } from "../src/config/matching.js";
import { buildMatches, calculateCandidateScores, collectTakenStudentIds, findMissingSkills, rankCandidates } from "../src/services/matchingService.js";

const event = { name: "Campus Hackathon", themes: ["AI", "Accessibility"] };
const noProjects = [];

test("matching weights are configurable and add up to one", () => {
  assert.deepEqual(matchingWeights, { coverage: 0.6, interests: 0.2, experience: 0.2, maxResults: 10, minScore: 0 });
  assert.equal(matchingWeights.coverage + matchingWeights.interests + matchingWeights.experience, 1);
});

test("missing skills compare normalized aliases and include member coverage", () => {
  const missing = findMissingSkills(
    { requiredSkills: ["NodeJS", "node js", "Node.js", "MongoDB", "ReactJS"] },
    [{ skills: ["Node.js", "react"] }],
  );
  assert.deepEqual(missing, ["MongoDB"]);
});

test("candidate scores use coverage, matching interests and related projects", () => {
  const result = calculateCandidateScores({
    _id: "candidate-1", fullName: "Ari Student", year: 2, branch: "Computing",
    skills: ["NodeJS"], interests: ["AI", "Finance"],
    projects: [{ technologies: ["node js"], contribution: "Built the server" }],
  }, ["Node.js", "MongoDB"], event);
  assert.equal(result.breakdown.coverage, 50);
  assert.equal(result.breakdown.interests, 50);
  assert.equal(result.breakdown.experience, 50);
  assert.equal(result.score, 50);
  assert.deepEqual(result.matchedSkills, ["Node.js"]);
  assert.equal(result.reason, "Covers Node.js. Interested in AI. Built 1 project using Node.js.");
});

test("coverage alone uses the configured 60 percent weight", () => {
  const result = calculateCandidateScores({ _id: "candidate-2", fullName: "Bee", skills: ["React", "Node.js"], interests: [], projects: noProjects }, ["React", "Node.js"], event);
  assert.equal(result.breakdown.coverage, 100);
  assert.equal(result.breakdown.interests, 0);
  assert.equal(result.breakdown.experience, 0);
  assert.equal(result.score, 60);
});

test("project experience scores one, two and three matching projects as planned", () => {
  for (const [count, expected] of [[1, 50], [2, 80], [3, 100]]) {
    const result = calculateCandidateScores({
      _id: `project-${count}`, fullName: "Project Student", skills: [], interests: [],
      projects: Array.from({ length: count }, () => ({ technologies: [], contribution: "Implemented React interface" })),
    }, ["React"], { name: "Campus Hackathon", themes: [] });
    assert.equal(result.breakdown.experience, expected);
  }
});

test("contribution matching uses whole skill names and ignores partial words", () => {
  const candidate = { _id: "contrib", fullName: "Project Student", skills: [], interests: [], projects: [{ contribution: "Built a nodejs API" }] };
  assert.equal(calculateCandidateScores(candidate, ["Node.js"], event).breakdown.experience, 50);
  assert.equal(calculateCandidateScores({ ...candidate, projects: [{ contribution: "Built supernodejsish behavior" }] }, ["Node.js"], event).breakdown.experience, 0);
});

test("ties sort by matched skills and then full name; zero-score results are removed", () => {
  const candidates = [
    { _id: "z", fullName: "Zed", skills: ["Node.js"], interests: [], projects: [{ contribution: "Built React" }] },
    { _id: "a", fullName: "Amy", skills: [], interests: ["AI"], projects: [{ contribution: "Built React" }] },
    { _id: "c", fullName: "Cara", skills: ["NodeJS"], interests: [], projects: [{ contribution: "Built React" }] },
    { _id: "none", fullName: "No Match", skills: [], interests: [], projects: [] },
  ];
  const ranked = rankCandidates(candidates, ["Node.js", "React"], event);
  assert.deepEqual(ranked.map(({ fullName }) => fullName), ["Cara", "Zed", "Amy"]);
  assert.ok(ranked.every((candidate) => !Object.hasOwn(candidate, "rawScore")));
});

test("ranked results are capped at the configured maximum of ten", () => {
  const candidates = Array.from({ length: 12 }, (_, index) => ({
    _id: String(index), fullName: `Student ${String(index).padStart(2, "0")}`,
    skills: ["React"], interests: [], projects: [],
  }));
  assert.equal(rankCandidates(candidates, ["React"], event).length, 10);
});

test("interest-only reason describes only the actual matched interest", () => {
  const result = calculateCandidateScores({ _id: "interest", fullName: "Taylor", skills: [], interests: ["AI"], projects: [] }, ["React"], event);
  assert.equal(result.reason, "Interested in AI.");
});

test("team and same-event member IDs include each team leader", () => {
  assert.deepEqual(collectTakenStudentIds([
    { leaderId: "lead-1", members: ["member-1"] },
    { leaderId: "lead-2", members: ["member-2"] },
  ]).sort(), ["lead-1", "lead-2", "member-1", "member-2"]);
});

test("teams without requirements return the requested empty state message", () => {
  assert.deepEqual(buildMatches({ team: { _id: "team-1", requiredSkills: [] } }), {
    teamId: "team-1", missingSkills: [], candidates: [], message: "Add required skills to your team to get matches.",
  });
});
