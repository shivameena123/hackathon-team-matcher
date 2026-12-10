import jwt from "jsonwebtoken";
import Student from "../models/Student.js";
import { logRouteError } from "../utils/routeErrors.js";

export async function requireAuth(request, response, next) {
  const token = request.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return response.status(401).json({ message: "Authentication required" });

  let payload;
  try { payload = jwt.verify(token, process.env.JWT_SECRET); }
  catch {
    return response.status(401).json({ message: "Invalid or expired token" });
  }
  try {
    const student = await Student.findById(payload.sub);
    if (!student) return response.status(401).json({ message: "Authentication required" });
    request.user = student;
    next();
  } catch (error) {
    logRouteError(`${request.method} ${request.path} authentication`, error);
    return response.status(500).json({ message: "Could not verify your account." });
  }
}

// Public read pages can personalize data for a signed-in visitor without
// requiring authentication to browse the underlying public information.
export async function optionalAuth(request, response, next) {
  if (!request.get("authorization")?.match(/^Bearer\s+(.+)$/i)) return next();
  return requireAuth(request, response, next);
}

export function requireAdmin(request, response, next) {
  if (request.user?.role !== "admin") return response.status(403).json({ message: "Admin access required" });
  next();
}
