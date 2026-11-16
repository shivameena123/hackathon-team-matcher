import mongoose from "mongoose";

const { Schema } = mongoose;
const invitationSchema = new Schema({
  teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true },
  eventId: { type: Schema.Types.ObjectId, ref: "Hackathon", required: true },
  invitedStudentId: { type: Schema.Types.ObjectId, ref: "Student", required: true },
  invitedById: { type: Schema.Types.ObjectId, ref: "Student", required: true },
  message: { type: String, trim: true, maxlength: 300 },
  status: { type: String, enum: ["pending", "accepted", "declined", "cancelled", "expired"], default: "pending" },
  expiresAt: { type: Date, default: () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
  respondedAt: { type: Date, default: null },
}, { timestamps: true });

invitationSchema.index({ teamId: 1, invitedStudentId: 1 }, {
  unique: true,
  name: "one_pending_invitation_per_team_student",
  partialFilterExpression: { status: "pending" },
});
invitationSchema.index({ invitedStudentId: 1, status: 1 });
invitationSchema.index({ teamId: 1, status: 1 });

const Invitation = mongoose.models.Invitation || mongoose.model("Invitation", invitationSchema);
export default Invitation;
