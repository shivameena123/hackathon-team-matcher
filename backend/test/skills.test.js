import test from "node:test";
import assert from "node:assert/strict";
import { normalizeSkill, normalizeSkills } from "../src/utils/skills.js";

test("trims spaces and uses lowercase names for comparison", () => {
  assert.equal(normalizeSkill("  TypeScript  "), "typescript");
  assert.equal(normalizeSkill("  "), "");
});

test("maps common skill aliases to one shared name", () => {
  assert.deepEqual(normalizeSkills(["node", "NodeJS", "NODE.JS", "ReactJS", "mongo"]), [
    "node.js",
    "react",
    "mongodb",
  ]);
});

test("removes duplicate skills after alias mapping", () => {
  assert.deepEqual(normalizeSkills([" React ", "reactjs", "REACT", " Mongo ", "mongodb"]), [
    "react",
    "mongodb",
  ]);
});

test("ignores blank and non-text values", () => {
  assert.deepEqual(normalizeSkills(["", "   ", null, 10, "Python"]), ["python"]);
  assert.deepEqual(normalizeSkills("React"), []);
});
