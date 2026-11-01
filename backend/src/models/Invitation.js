import mongoose from "mongoose";

const { Schema } = mongoose;

const invitationSchema = new Schema(
  {
    team: { type: Schema.Types.ObjectId, ref: "Team", required: true },
    hackathon: { type: Schema.Types.ObjectId, ref: "Hackathon", required: true },
    from: { type: Schema.Types.ObjectId, ref: "Student", required: true },
    to: { type: Schema.Types.ObjectId, ref: "Student", required: true },
    message: { type: String, trim: true, maxlength: 1000 },
    status: {
      type: String,
      enum: ["pending", "accepted", "declined", "cancelled"],
      default: "pending",
      index: true,
    },
  },
  { timestamps: true },
);

invitationSchema.index(
  { team: 1, to: 1 },
  {
    unique: true,
    name: "one_pending_invitation_per_team_recipient",
    partialFilterExpression: { status: "pending" },
  },
);

const Invitation = mongoose.models.Invitation || mongoose.model("Invitation", invitationSchema);

export default Invitation;
