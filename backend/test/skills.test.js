import test from "node:test";
import assert from "node:assert/strict";
import { normalizeSkill, normalizeSkills, skillComparisonKey } from "../src/utils/skills.js";

test("uses a compact comparison key for spaces and punctuation", () => {
  const spellings = ["node js", "NodeJS", "Node.js", "node-js", "node_js"];
  assert.deepEqual(new Set(spellings.map(skillComparisonKey)), new Set(["nodejs"]));
  assert.deepEqual(normalizeSkills(spellings), ["Node.js"]);
});

test("maps configured aliases to canonical display labels", () => {
  assert.deepEqual(normalizeSkills(["node", "NodeJSDev", "ReactJS", "mongo", "expressjs", "js", "ts", "nextjs", "vue", "py", "html5", "css3", "postgres", "ml", "uxui", "datastructures", "github"]), [
    "Node.js", "React", "MongoDB", "Express.js", "JavaScript", "TypeScript", "Next.js", "Vue.js", "Python", "HTML", "CSS", "PostgreSQL", "Machine Learning", "UI/UX", "DSA", "GitHub",
  ]);
});

test("maps React aliases and removes duplicates by comparison key", () => {
  assert.deepEqual(normalizeSkills(["React", "reactjs", "REACT.JS", " Mongo ", "mongo-db", "MongoDB"]), ["React", "MongoDB"]);
});

test("titles unknown skills sensibly while keeping deliberate capitalization", () => {
  assert.deepEqual(normalizeSkills(["tailwind css", "SQL Server", "fooBAR", "tailwind-css"]), ["Tailwind Css", "SQL Server", "fooBAR"]);
  assert.equal(normalizeSkill("  "), "");
});

test("drops empty and non-text entries and rejects non-array input", () => {
  assert.deepEqual(normalizeSkills(["", "   ", null, 10, "Python"]), ["Python"]);
  assert.deepEqual(normalizeSkills("React"), []);
});
