import mongoose from "mongoose";
import { cleanSkillLabels } from "../utils/skills.js";

const { Schema } = mongoose;

const problemStatementSchema = new Schema({
  title: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 1000, default: "" },
  suggestedSkills: {
    type: [{ type: String, trim: true }],
    default: [],
    validate: { validator: (items) => items.length <= 10, message: "A problem statement can suggest at most 10 skills." },
  },
}, { _id: true });

function isHttpUrl(value) {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return (parsed.protocol === "http:" || parsed.protocol === "https:") && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

const hackathonSchema = new Schema(
  {
    // API label `title` maps to the existing Hackathon `name` field.
    name: { type: String, required: true, trim: true, maxlength: 120 },
    organizer: { type: String, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 2000 },
    themes: {
      type: [{ type: String, trim: true }],
      default: [],
      validate: { validator: (items) => items.length <= 10, message: "A hackathon can have at most 10 themes." },
    },
    requiredSkills: {
      type: [{ type: String, trim: true }],
      default: [],
      validate: { validator: (items) => items.length <= 20, message: "A hackathon can have at most 20 required skills." },
    },
    problemStatements: {
      type: [problemStatementSchema],
      default: [],
      validate: { validator: (items) => items.length <= 20, message: "A hackathon can have at most 20 problem statements." },
    },
    mode: { type: String, enum: ["online", "in-person", "hybrid"] },
    location: { type: String, trim: true, maxlength: 160 },
    city: { type: String, trim: true, maxlength: 80 },
    state: { type: String, trim: true, maxlength: 80 },
    country: { type: String, trim: true, maxlength: 80 },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    teamSizeMin: { type: Number, required: true, min: 1, default: 1 },
    teamSizeMax: { type: Number, required: true, min: 1, default: 4 },
    registrationLink: {
      type: String,
      trim: true,
      validate: { validator: isHttpUrl, message: "Registration link must be a valid http or https URL." },
    },
    registrationDeadline: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: "Student" },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "Student" },
    reviewedAt: { type: Date },
    rejectionReason: { type: String, trim: true, maxlength: 300 },
    source: { type: String, enum: ["manual", "email"], default: "manual" },
    originalEmailText: { type: String, select: false },
    isDemo: { type: Boolean, default: false, index: true },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      index: true,
    },
  },
  { timestamps: true },
);

hackathonSchema.pre("validate", function validateHackathonDetails() {
  for (const problem of this.problemStatements || []) {
    problem.suggestedSkills = cleanSkillLabels(problem.suggestedSkills || []);
  }
  if (this.startDate && this.endDate && this.endDate <= this.startDate) {
    this.invalidate("endDate", "The end date must be after the start date.");
  }

  if (this.registrationDeadline && this.startDate && this.registrationDeadline > this.startDate) {
    this.invalidate("registrationDeadline", "The registration deadline must be on or before the start date.");
  }

  if (this.teamSizeMin != null && this.teamSizeMax != null && this.teamSizeMin > this.teamSizeMax) {
    this.invalidate("teamSizeMax", "The minimum team size cannot be greater than the maximum.");
  }
});

hackathonSchema.index({ startDate: 1, status: 1 });

const Hackathon = mongoose.models.Hackathon || mongoose.model("Hackathon", hackathonSchema);

export default Hackathon;
