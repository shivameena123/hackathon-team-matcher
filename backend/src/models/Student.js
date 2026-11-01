import mongoose from "mongoose";

const { Schema } = mongoose;

const projectSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 500 },
    technologies: {
      type: [{ type: String, trim: true }],
      default: [],
      validate: { validator: (items) => items.length <= 15, message: "A project can have at most 15 technologies." },
    },
    // API label `myContribution` maps to this existing field.
    contribution: { type: String, trim: true, maxlength: 300 },
    // API label `githubLink` maps to this existing generic project URL.
    url: { type: String, trim: true, maxlength: 2048 },
    demoLink: { type: String, trim: true, maxlength: 2048 },
  },
  { _id: false },
);

const studentSchema = new Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid email address."],
    },
    passwordHash: { type: String, select: false },
    role: { type: String, enum: ["student", "admin"], default: "student" },
    isDemo: { type: Boolean, default: false, index: true },
    college: { type: String, trim: true, maxlength: 120 },
    year: { type: Number, min: 1, max: 8 },
    branch: { type: String, trim: true, maxlength: 120 },
    bio: { type: String, trim: true, maxlength: 300 },
    skills: {
      type: [{ type: String, trim: true }],
      default: [],
      validate: { validator: (items) => items.length <= 30, message: "A profile can have at most 30 skills." },
    },
    interests: {
      type: [{ type: String, trim: true }],
      default: [],
      validate: { validator: (items) => items.length <= 20, message: "A profile can have at most 20 interests." },
    },
    preferredRoles: [{ type: String, trim: true }],
    availability: { type: String, enum: ["available", "busy"], default: "available" },
    projects: {
      type: [projectSchema],
      default: [],
      validate: { validator: (items) => items.length <= 10, message: "A profile can have at most 10 projects." },
    },
  },
  { timestamps: true },
);

studentSchema.index({ email: 1 }, { unique: true });

const Student = mongoose.models.Student || mongoose.model("Student", studentSchema);

export default Student;
