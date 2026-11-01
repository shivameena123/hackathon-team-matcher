import mongoose from "mongoose";

const { Schema } = mongoose;

const teamSchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, ref: "Hackathon", required: true, index: true },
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
    projectName: { type: String, trim: true, maxlength: 120 },
    projectDescription: { type: String, trim: true, maxlength: 2000 },
    requiredSkills: [{ type: String, trim: true }],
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

teamSchema.index({ eventId: 1, status: 1 });
teamSchema.index({ leaderId: 1 });
teamSchema.index({ members: 1 });

const Team = mongoose.models.Team || mongoose.model("Team", teamSchema);

export default Team;
