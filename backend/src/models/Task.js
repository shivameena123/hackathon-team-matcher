import mongoose from "mongoose";

const { Schema } = mongoose;

const taskSchema = new Schema({
  teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true },
  title: { type: String, required: true, trim: true, minlength: 1, maxlength: 100 },
  description: { type: String, trim: true, maxlength: 500, default: "" },
  assigneeId: { type: Schema.Types.ObjectId, ref: "Student", default: null },
  createdById: { type: Schema.Types.ObjectId, ref: "Student", required: true },
  status: { type: String, enum: ["todo", "doing", "done"], default: "todo", index: true },
  dueDate: { type: Date, default: null },
  completedAt: { type: Date, default: null },
}, { timestamps: true });

taskSchema.index({ teamId:  1, status: 1 });
taskSchema.index({ assigneeId: 1, status: 1 });

const Task = mongoose.models.Task || mongoose.model("Task", taskSchema);
export default Task;
