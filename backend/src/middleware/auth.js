import jwt from "jsonwebtoken";
import Student from "../models/Student.js";

export async function requireAuth(request, response, next) {
  const token = request.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return response.status(401).json({ message: "Authentication required" });

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const student = await Student.findById(payload.sub);
    if (!student) return response.status(401).json({ message: "Authentication required" });
    request.user = student;
    next();
  } catch {
    return response.status(401).json({ message: "Invalid or expired token" });
  }
}

export function requireAdmin(request, response, next) {
  if (request.user?.role !== "admin") return response.status(403).json({ message: "Admin access required" });
  next();
}
