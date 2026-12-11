const idOf = (value) => String(value?._id ?? value ?? "");

export function slotKeyOf(team) {
  return {
    eventId: idOf(team?.eventId),
    problemStatementId: idOf(team?.problemStatementId) || null,
  };
}

export function sameSlotKey(left, right) {
  const a = slotKeyOf(left);
  const b = slotKeyOf(right);
  // Membership is restricted to one team per hackathon. Problem statements label
  // teams but do not create separate membership slots.
  return a.eventId === b.eventId;
}

export function membersInTeam(team) {
  const ids = [...(Array.isArray(team?.members) ? team.members : [])];
  if (team?.leaderId && !ids.some((id) => idOf(id) === idOf(team.leaderId))) ids.unshift(team.leaderId);
  return ids;
}

export function sameSlotTeams(team, teams = []) {
  return teams.filter((candidate) => sameSlotKey(candidate, team));
}

export function studentHasTeamForSlot(studentId, team, teams = []) {
  const target = idOf(studentId);
  return sameSlotTeams(team, teams).some((candidate) => membersInTeam(candidate).some((memberId) => idOf(memberId) === target));
}

export async function findStudentTeamForSlot(studentId, team, model) {
  if (!team?.eventId) return null;
  const teams = await model.find({ eventId: team.eventId }).select("_id eventId problemStatementId leaderId members name projectName").lean();
  return sameSlotTeams(team, teams).find((candidate) => membersInTeam(candidate).some((memberId) => idOf(memberId) === idOf(studentId))) || null;
}

export function problemStatementValidationError(event, problemStatementId) {
  if (!event) return "Choose a valid hackathon.";
  const statements = Array.isArray(event.problemStatements) ? event.problemStatements : [];
  const selectedId = idOf(problemStatementId);
  if (statements.length && !selectedId) return "Choose a problem statement for this hackathon.";
  if (!statements.length && selectedId) return "This hackathon has no problem statements; leave the problem selection empty.";
  if (selectedId && !statements.some((statement) => idOf(statement) === selectedId)) return "Choose a problem statement from this hackathon.";
  return "";
}
