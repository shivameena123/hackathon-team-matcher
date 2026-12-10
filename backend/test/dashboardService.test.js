import test from "node:test";
import assert from "node:assert/strict";
import { chooseAdminNextStep, chooseStudentNextStep, profileCompleteness } from "../src/services/dashboardService.js";

test("profile completeness is calculated in four 25 percent steps", () => {
  assert.deepEqual(profileCompleteness({}), { completeness: 0, missing: ["skills", "interests", "projects", "availability"], availability: "" });
  assert.equal(profileCompleteness({ skills: ["React"] }).completeness, 25);
  assert.equal(profileCompleteness({ skills: ["React"], interests: ["AI"] }).completeness, 50);
  assert.equal(profileCompleteness({ skills: ["React"], interests: ["AI"], projects: [{}] }).completeness, 75);
  assert.deepEqual(profileCompleteness({ skills: ["React"], interests: ["AI"], projects: [{}], availability: "available" }), { completeness: 100, missing: [], availability: "available" });
  assert.deepEqual(profileCompleteness({ skills: ["React"], interests: ["AI"], projects: [{}], availability: "busy" }).missing, ["availability"]);
});

test("student next-step rules follow the requested first-match order", () => {
  const full = { completeness: 100, availability: "available", teamCount: 1 };
  assert.equal(chooseStudentNextStep({ ...full, completeness: 75, invitationPending: 2 }).key, "complete-profile");
  assert.equal(chooseStudentNextStep({ ...full, invitationPending: 2, leaderRequestPending: 4 }).key, "invitations");
  assert.equal(chooseStudentNextStep({ ...full, leaderRequestPending: 4, availability: "busy" }).key, "join-requests");
  assert.equal(chooseStudentNextStep({ ...full, availability: "busy", teamCount: 0 }).key, "availability");
  assert.equal(chooseStudentNextStep({ ...full, teamCount: 0, overdueCount: 2 }).key, "find-team");
  assert.deepEqual(chooseStudentNextStep({ ...full, overdueCount: 2, overdueTeamId: "team-1" }), { key: "overdue-tasks", message: "You have 2 overdue tasks.", link: "/teams/team-1" });
  assert.equal(chooseStudentNextStep(full).key, "caught-up");
});

test("admin next step points to review when items wait and reports an empty queue", () => {
  assert.deepEqual(chooseAdminNextStep(3), { key: "pending-hackathons", message: "3 hackathons wait for approval.", link: "/admin/hackathons/pending" });
  assert.deepEqual(chooseAdminNextStep(0), { key: "no-pending-hackathons", message: "No hackathons are waiting.", link: "/admin/hackathons/pending" });
});
