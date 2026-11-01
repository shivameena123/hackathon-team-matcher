import "dotenv/config";
import express from "express";
import { connectDatabase, default as mongoose, isDatabaseConnected } from "./config/database.js";
import Hackathon from "./models/Hackathon.js";
import Student from "./models/Student.js";
import Team from "./models/Team.js";
import Invitation from "./models/Invitation.js";

const app = express();
const port = Number(process.env.PORT) || 5000;

app.get("/api/health", (_request, response) => {
  const connected = isDatabaseConnected();
  response.status(connected ? 200 : 503).json({
    status: connected ? "ok" : "error",
    service: "hackmatch-api",
    database: connected ? "connected" : "disconnected",
  });
});

app.use((_request, response) => {
  response.status(404).json({ message: "Route not found" });
});

try {
  await connectDatabase();
  await Promise.all([Student.init(), Hackathon.init(), Team.init(), Invitation.init()]);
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
