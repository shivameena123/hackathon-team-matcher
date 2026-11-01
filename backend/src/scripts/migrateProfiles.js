import "dotenv/config";
import { connectDatabase, default as mongoose } from "../config/database.js";
import Student from "../models/Student.js";

try {
  await connectDatabase();
  const oldSchedules = await Student.collection.countDocuments({ availability: { $type: "array", $ne: [] } });
  if (oldSchedules > 0) {
    throw new Error(`Found ${oldSchedules} student(s) with dated availability schedules. Review those records before converting the field to Available/Busy.`);
  }

  const result = await Student.collection.updateMany(
    { $or: [{ availability: { $type: "array" } }, { availability: { $exists: false } }, { availability: null }] },
    { $set: { availability: "available" } },
  );
  console.log(`Profile migration finished: ${result.modifiedCount} empty or missing availability value(s) set to Available.`);
} catch (error) {
  console.error(`Profile migration stopped (${error.message}).`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
