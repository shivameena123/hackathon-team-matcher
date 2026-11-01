import "dotenv/config";
import { connectDatabase, default as mongoose } from "../config/database.js";
import Hackathon from "../models/Hackathon.js";
import Student from "../models/Student.js";

if (process.env.NODE_ENV?.toLowerCase() === "production") {
  console.error("Demo data can only be cleared in development. The clear command will not run in production.");
  process.exit(1);
}

try {
  await connectDatabase();
  const [students, hackathons] = await Promise.all([
    Student.deleteMany({ isDemo: true }),
    Hackathon.deleteMany({ isDemo: true }),
  ]);

  console.log(`Removed ${students.deletedCount} demo students and ${hackathons.deletedCount} demo hackathons.`);
} catch (error) {
  console.error(`Demo data was not cleared (${error.name}). Check the local database connection.`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
