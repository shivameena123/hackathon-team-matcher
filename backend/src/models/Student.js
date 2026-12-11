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
    homeCity: { type: String, trim: true, maxlength: 80 },
    homeState: { type: String, trim: true, maxlength: 80 },
    country: { type: String, trim: true, maxlength: 80 },
    bio: { type: String, trim: true, maxlength: 500 },
    linkedinUrl: { type: String, trim: true, maxlength: 200, validate: { validator: (value) => !value || /^https:\/\/[A-Za-z0-9.-]+(?::\d+)?(?:[/?#][^\s]*)?$/i.test(value), message: "LinkedIn link must use HTTPS." } },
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
    preferredRoles: {
      type: [{ type: String, trim: true, enum: ["Frontend", "Backend", "Database", "UI/UX", "Mobile", "DevOps", "ML/AI", "Data", "Testing", "Product", "Presentation", "Hardware", "Game Dev"] }],
      default: [],
      validate: { validator: (items) => items.length <= 6, message: "Choose at most 6 preferred roles." },
    },
    participationModes: { type: [{ type: String, enum: ["online", "in-person", "hybrid"] }], default: [], validate: { validator: (items) => items.length <= 3, message: "Choose up to three participation modes." } },
    travelPreference: { type: String, enum: ["", "local", "state", "country", "international"], default: "" },
    preferredLocations: { type: [{ type: String, trim: true, maxlength: 80 }], default: [], validate: { validator: (items) => items.length <= 10, message: "Choose up to 10 preferred locations." } },
    canContributeToCosts: { type: Boolean, default: false },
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
