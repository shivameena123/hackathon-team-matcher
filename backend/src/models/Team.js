import mongoose from "mongoose";
import Hackathon from "./Hackathon.js";
import { problemStatementValidationError } from "../services/teamSlots.js";

const { Schema } = mongoose;

const teamSchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, ref: "Hackathon", required: true, index: true },
    problemStatementId: { type: Schema.Types.ObjectId, default: null, immutable: true },
    leaderId: { type: Schema.Types.ObjectId, ref: "Student", required: true },
    // New teams store the leader and all accepted members together in `members`.
    members: {
      type: [{ type: Schema.Types.ObjectId, ref: "Student" }],
      default: undefined,
      validate: [
        {
          validator(members) {
            return !Array.isArray(members) || members.length <= this.maxSize;
          },
          message: "Team members cannot exceed the maximum team size.",
        },
        {
          validator(members) {
            if (!this.leaderId || !Array.isArray(members)) return true;
            return members.some((memberId) => memberId.equals(this.leaderId));
          },
          message: "The team leader must also be included in members.",
        },
        {
          validator(members) {
            if (!Array.isArray(members)) return true;
            return new Set(members.map(String)).size === members.length;
          },
          message: "A student cannot appear more than once in team members.",
        },
      ],
    },
    name: { type: String, trim: true, maxlength: 80 },
    projectName: { type: String, trim: true, maxlength: 120 },
    projectDescription: { type: String, trim: true, maxlength: 1000 },
    requiredSkills: {
      type: [{ type: String, trim: true }],
      default: [],
      validate: { validator: (items) => items.length <= 20, message: "A team can list at most 20 required skills." },
    },
    interestTags: [{ type: String, trim: true }],
    maxSize: { type: Number, min: 1 },
    lookingForMembers: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ["recruiting", "full", "closed"],
      default: "recruiting",
      index: true,
    },
  },
  { timestamps: true },
);

teamSchema.pre("validate", function validateMembersAndCapacity() {
  if (this.maxSize == null) this.maxSize = 4;
  if (this.members === undefined && this.leaderId) this.members = [this.leaderId];
});

teamSchema.pre("validate", async function validateProblemSlot() {
  if (!this.isNew || !this.eventId || Hackathon.db.readyState !== 1) return;
  const event = await Hackathon.findById(this.eventId).select("problemStatements._id").lean();
  const message = problemStatementValidationError(event, this.problemStatementId);
  if (message) this.invalidate("problemStatementId", message);
});

teamSchema.index({ eventId: 1, status: 1 });
teamSchema.index({ leaderId: 1 });
teamSchema.index({ members: 1 });
// A student (including the leader) can belong to only one team per hackathon.
teamSchema.index({ eventId: 1, members: 1 }, { unique: true, name: "unique_student_team_per_hackathon" });

const Team = mongoose.models.Team || mongoose.model("Team", teamSchema);

export default Team;
