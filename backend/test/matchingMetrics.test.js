import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { evaluateRanking } from "../src/services/matchingMetrics.js";
import { evaluationScenarios } from "../scripts/evaluationScenarios.js";

test("ranking metrics calculate top-1, top-3 and average rank", () => {
  const result = evaluateRanking([{ expectedRank: 1 }, { expectedRank: 3 }, { expectedRank: 5 }, { expectedRank: null }]);
  assert.equal(result.top1, 1 / 3);
  assert.equal(result.top3, 2 / 3);
  assert.equal(result.averageRank, 3);
});

test("evaluation scenarios have the required in-memory fixture shape", () => {
  assert.equal(evaluationScenarios.length, 10);
  for (const scenario of evaluationScenarios) {
    assert.equal(typeof scenario.name, "string");
    assert.equal(typeof scenario.hackathon.name, "string");
    assert.ok(Array.isArray(scenario.hackathon.themes));
    assert.ok(Array.isArray(scenario.team.requiredSkills));
    assert.ok(Array.isArray(scenario.team.members));
    assert.ok(scenario.candidates.length >= 6 && scenario.candidates.length <= 20);
    assert.ok(scenario.candidates.every((candidate) => Array.isArray(candidate.skills) && Array.isArray(candidate.interests) && Array.isArray(candidate.projects)));
  }
});

test("evaluation script does not import or connect to the database", async () => {
  const script = await readFile(new URL("../scripts/evaluate-matching.js", import.meta.url), "utf8");
  assert.doesNotMatch(script, /connectDB|mongoose\.connect|from\s+["'][^"']*(?:database|db|models)[^"']*["']/i);
  assert.match(script, /buildMatches/);
});
