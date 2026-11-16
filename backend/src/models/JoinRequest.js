import mongoose from "mongoose";

const { Schema } = mongoose;
const joinRequestSchema = new Schema({
  teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true },
  eventId: { type: Schema.Types.ObjectId, ref: "Hackathon", required: true },
  studentId: { type: Schema.Types.ObjectId, ref: "Student", required: true },
  message: { type: String, trim: true, maxlength: 300 },
  status: { type: String, enum: ["pending", "accepted", "declined", "cancelled", "expired"], default: "pending" },
  expiresAt: { type: Date, default: () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
  respondedAt: { type: Date, default: null },
}, { timestamps: true });

joinRequestSchema.index({ teamId: 1, studentId: 1 }, { unique: true, name: "one_pending_join_request_per_team_student", partialFilterExpression: { status: "pending" } });
joinRequestSchema.index({ studentId: 1, status: 1 });
joinRequestSchema.index({ teamId: 1, status: 1 });

const JoinRequest = mongoose.models.JoinRequest || mongoose.model("JoinRequest", joinRequestSchema);
export default JoinRequest;
