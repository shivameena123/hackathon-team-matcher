import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import { connectDatabase, default as mongoose, isDatabaseConnected } from "./config/database.js";
import Hackathon from "./models/Hackathon.js";
import Student from "./models/Student.js";
import Team from "./models/Team.js";
import Invitation from "./models/Invitation.js";
import JoinRequest from "./models/JoinRequest.js";
import Task from "./models/Task.js";
import Rating from "./models/Rating.js";
import authRoutes from "./routes/authRoutes.js";
import profileRoutes from "./routes/profileRoutes.js";
import hackathonRoutes from "./routes/hackathonRoutes.js";
import teamRoutes from "./routes/teamRoutes.js";
import invitationRoutes from "./routes/invitationRoutes.js";
import joinRequestRoutes from "./routes/joinRequestRoutes.js";
import taskRoutes from "./routes/taskRoutes.js";
import ratingRoutes from "./routes/ratingRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error("JWT_SECRET must be set to at least 32 characters. Add a long random value to backend/.env before starting the API.");
  process.exit(1);
}
if (!process.env.CLIENT_URL) {
  console.error("CLIENT_URL is required to restrict API access to your frontend origin. Add it to backend/.env.");
  process.exit(1);
}

const app = express();
const port = Number(process.env.PORT) || 5000;

app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json({ limit: "10kb" }));

// Keep the health check ahead of routers that apply authentication middleware
// to every request on their mounted path.
app.get("/api/health", (_request, response) => {
  const connected = isDatabaseConnected();
  response.status(connected ? 200 : 503).json({
    status: connected ? "ok" : "error",
    service: "hackmatch-api",
    database: connected ? "connected" : "disconnected",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api", profileRoutes);
app.use("/api/hackathons", hackathonRoutes);
app.use("/api", joinRequestRoutes);
app.use("/api", taskRoutes);
app.use("/api", ratingRoutes);
app.use("/api", dashboardRoutes);
app.use("/api/teams", teamRoutes);
app.use("/api", invitationRoutes);

app.use((_request, response) => {
  response.status(404).json({ message: "Route not found" });
});

try {
  await connectDatabase();
  await Promise.all([Student.init(), Hackathon.init(), Team.init(), Invitation.init(), JoinRequest.init(), Task.init(), Rating.init()]);
  console.log("Connected to MongoDB.");
  console.log("Student, hackathon and team data structures are ready.");

  const server = app.listen(port, () => {
    console.log(`HackMatch API listening on http://localhost:${port}`);
  });

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      server.close(() => {
        mongoose.disconnect().finally(() => process.exit(0));
      });
    });
  }
} catch (error) {
  console.error(`Could not connect to MongoDB (${error.name}). Check backend/.env and make sure MongoDB is running.`);
  process.exitCode = 1;
}
