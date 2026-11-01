import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import Student from "../models/Student.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";

const router = Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false });
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const publicUser = (student) => ({
  id: student._id,
  fullName: student.fullName,
  email: student.email,
  role: student.role,
  college: student.college,
  year: student.year,
  skills: student.skills,
  interests: student.interests,
});

router.post("/register", authLimiter, async (request, response) => {
  const { name, email, password, collegeYear } = request.body ?? {};
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (typeof name !== "string" || !name.trim()) return response.status(400).json({ message: "Enter your full name", field: "name" });
  if (!emailPattern.test(normalizedEmail)) return response.status(400).json({ message: "Enter a valid email address", field: "email" });
  if (typeof password !== "string" || password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return response.status(400).json({ message: "Use at least 8 characters, including a letter and a number", field: "password" });
  }
  const year = collegeYear === undefined || collegeYear === "" ? undefined : Number(collegeYear);
  if (year !== undefined && (!Number.isInteger(year) || year < 1 || year > 8)) return response.status(400).json({ message: "Enter a valid college year", field: "collegeYear" });

  try {
    if (await Student.exists({ email: normalizedEmail })) return response.status(409).json({ message: "Email already registered", field: "email" });
    const student = await Student.create({
      fullName: name.trim(), email: normalizedEmail,
      passwordHash: await bcrypt.hash(password, 10), role: "student", year,
    });
    return response.status(201).json({ user: publicUser(student) });
  } catch (error) {
    if (error?.code === 11000) return response.status(409).json({ message: "Email already registered", field: "email" });
    if (error?.name === "ValidationError") return response.status(400).json({ message: "Please check the information and try again" });
    return response.status(500).json({ message: "Could not create your account" });
  }
});

router.post("/login", authLimiter, async (request, response) => {
  const email = typeof request.body?.email === "string" ? request.body.email.trim().toLowerCase() : "";
  const password = request.body?.password;
  const student = await Student.findOne({ email }).select("+passwordHash");
  if (!student || typeof password !== "string" || !await bcrypt.compare(password, student.passwordHash ?? "")) {
    return response.status(401).json({ message: "Invalid email or password" });
  }
  const token = jwt.sign({ sub: student._id.toString() }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || "7d" });
  return response.json({ token, user: publicUser(student) });
});

router.get("/me", requireAuth, (request, response) => response.json({ user: publicUser(request.user) }));
router.get("/admin-check", requireAuth, requireAdmin, (_request, response) => response.json({ message: "Admin access granted" }));

export default router;
