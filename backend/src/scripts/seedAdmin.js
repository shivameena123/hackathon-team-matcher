import "dotenv/config";
import bcrypt from "bcryptjs";
import { connectDatabase, default as mongoose } from "../config/database.js";
import Student from "../models/Student.js";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
if (process.env.NODE_ENV === "production" && process.env.ALLOW_ADMIN_SEED !== "true") {
  console.error('Admin seeding in production requires ALLOW_ADMIN_SEED="true".');
  process.exit(1);
}
if (!email || !password) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD before running npm run seed:admin.");
  process.exit(1);
}
if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
  console.error("ADMIN_PASSWORD must be at least 8 characters and include a letter and a number.");
  process.exit(1);
}

try {
  await connectDatabase();
  const passwordHash = await bcrypt.hash(password, 10);
  const admin = await Student.findOneAndUpdate(
    { email },
    { $set: { fullName: "HackMatch Admin", passwordHash, role: "admin", isDemo: false } },
    { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true },
  );
  console.log(`Admin account ready for ${admin.email}.`);
} catch (error) {
  console.error(`Could not create admin account (${error.name}).`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
