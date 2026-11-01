import mongoose from "mongoose";

const { Schema } = mongoose;

const availabilitySchema = new Schema(
  {
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    note: { type: String, trim: true, maxlength: 200 },
  },
  { _id: false },
);

const projectSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 1000 },
    technologies: [{ type: String, trim: true }],
    contribution: { type: String, trim: true, maxlength: 500 },
    url: { type: String, trim: true },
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
    skills: [{ type: String, trim: true }],
    interests: [{ type: String, trim: true }],
    preferredRoles: [{ type: String, trim: true }],
    availability: { type: [availabilitySchema], default: [] },
    projects: { type: [projectSchema], default: [] },
  },
  { timestamps: true },
);

studentSchema.index({ email: 1 }, { unique: true });

const Student = mongoose.models.Student || mongoose.model("Student", studentSchema);

export default Student;
