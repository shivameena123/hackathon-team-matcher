export function profileCompleteness(student = {}) {
  const checks = [
    ["skills", Array.isArray(student.skills) && student.skills.length > 0],
    ["interests", Array.isArray(student.interests) && student.interests.length > 0],
    ["projects", Array.isArray(student.projects) && student.projects.length > 0],
    ["availability", student.availability === "available"],
  ];
  const completeCount = checks.filter(([, complete]) => complete).length;
  return { completeness: completeCount * 25, missing: checks.filter(([, complete]) => !complete).map(([field]) => field), availability: student.availability || "" };
}

export function chooseStudentNextStep({ completeness, invitationPending = 0, leaderRequestPending = 0, availability, teamCount = 0, overdueCount = 0, overdueTeamId }) {
  if (completeness < 100) return { key: "complete-profile", message: "Complete your profile so teams can find you.", link: "/profile" };
  if (invitationPending > 0) return { key: "invitations", message: `You have ${invitationPending} invitations waiting.`, link: "/invitations" };
  if (leaderRequestPending > 0) return { key: "join-requests", message: `${leaderRequestPending} students asked to join your team.`, link: "/teams/mine" };
  if (availability === "busy") return { key: "availability", message: "You are set to Busy, so teams cannot invite you.", link: "/profile" };
  if (teamCount === 0) return { key: "find-team", message: "Find a team or create your own.", link: "/teams/find" };
  if (overdueCount > 0) return { key: "overdue-tasks", message: `You have ${overdueCount} overdue tasks.`, link: overdueTeamId ? `/teams/${overdueTeamId}` : "/teams/mine" };
  return { key: "caught-up", message: "You are all caught up.", link: "/dashboard" };
}

export function chooseAdminNextStep(pending) {
  return pending > 0
    ? { key: "pending-hackathons", message: `${pending} hackathons wait for approval.`, link: "/admin/hackathons/pending" }
    : { key: "no-pending-hackathons", message: "No hackathons are waiting.", link: "/admin/hackathons/pending" };
}
