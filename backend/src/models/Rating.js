import mongoose from "mongoose";

const { Schema } = mongoose;

const ratingSchema = new Schema({
  teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true },
  fromStudentId: { type: Schema.Types.ObjectId, ref: "Student", required: true },
  toStudentId: { type: Schema.Types.ObjectId, ref: "Student", required: true },
  score: { type: Number, required: true, min: 1, max: 5, validate: { validator: Number.isInteger, message: "Score must be a whole number." } },
  comment: { type: String, trim: true, maxlength: 300, default: "" },
}, { timestamps: true });

ratingSchema.index({ teamId: 1, fromStudentId: 1, toStudentId: 1 }, { unique: true, name: "unique_team_author_teammate_rating" });
ratingSchema.index({ toStudentId: 1 });

const Rating = mongoose.models.Rating || mongoose.model("Rating", ratingSchema);
export default Rating;
