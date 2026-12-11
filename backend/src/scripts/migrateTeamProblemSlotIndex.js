import "dotenv/config";
import { connectDatabase, default as mongoose } from "../config/database.js";
import Team from "../models/Team.js";
import { membersInTeam } from "../services/teamSlots.js";

try {
  await connectDatabase();
  const teams = await Team.find({}).select("_id eventId leaderId members").lean();
  const membershipByEvent = new Map();
  for (const team of teams) {
    const eventKey = String(team.eventId);
    if (!membershipByEvent.has(eventKey)) membershipByEvent.set(eventKey, new Map());
    const studentTeams = membershipByEvent.get(eventKey);
    for (const studentId of membersInTeam(team).map(String)) {
      const existing = studentTeams.get(studentId);
      if (existing && existing !== String(team._id)) {
        console.error(`Cannot restore one-team-per-hackathon: student ${studentId} appears in teams ${existing} and ${team._id} for event ${eventKey}. Resolve this membership conflict, then rerun.`);
        process.exitCode = 1;
        break;
      }
      studentTeams.set(studentId, String(team._id));
    }
    if (process.exitCode) break;
  }
  if (process.exitCode) throw new Error("Membership conflicts found; no indexes changed.");
  const indexes = await Team.collection.indexes();
  const slotIndex = indexes.find((index) => index.name === "unique_student_team_per_problem");
  if (slotIndex) {
    await Team.collection.dropIndex(slotIndex.name);
    console.log("Dropped the problem-slot membership index.");
  } else {
    console.log("The problem-slot membership index is not present.");
  }
  await Team.createIndexes();
  console.log("Created indexes for the one-team-per-hackathon rule.");
} catch (error) {
  console.error(`Could not update the team slot index (${error.name}).`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
