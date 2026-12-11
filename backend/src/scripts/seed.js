import "dotenv/config";
import { connectDatabase, default as mongoose } from "../config/database.js";
import Hackathon from "../models/Hackathon.js";
import Student from "../models/Student.js";

if (process.env.NODE_ENV?.toLowerCase() === "production") {
  console.error("Seed data is for local development only. The seed command will not run in production.");
  process.exit(1);
}

const skillSets = [
  ["React", "JavaScript", "CSS"],
  ["Node.js", "Express", "MongoDB"],
  ["Python", "Machine Learning", "Pandas"],
  ["Figma", "UI Design", "CSS"],
  ["Java", "Spring", "SQL"],
  ["React", "Node.js", "MongoDB"],
  ["Python", "FastAPI", "PostgreSQL"],
  ["Flutter", "Dart", "Firebase"],
  ["JavaScript", "React", "Testing"],
  ["C++", "Algorithms", "Arduino"],
  ["Node.js", "TypeScript", "Docker"],
  ["Figma", "HTML", "Accessibility"],
];

const demoStudents = Array.from({ length: 12 }, (_, index) => ({
  fullName: `Demo Student ${index + 1}`,
  email: `demo${index + 1}@example.com`,
  college: "Example Demo University",
  year: (index % 4) + 1,
  skills: skillSets[index],
  interests: index % 2 === 0 ? ["Climate tech", "Education"] : ["Open source", "Health tech"],
  preferredRoles: index % 3 === 0 ? ["Frontend"] : ["Backend", "Product"],
  homeCity: ["Pune", "Mumbai", "Bengaluru", "Delhi"][index % 4],
  homeState: ["Maharashtra", "Maharashtra", "Karnataka", "Delhi"][index % 4],
  country: "India",
  participationModes: index % 2 ? ["online", "hybrid"] : ["online", "in-person", "hybrid"],
  travelPreference: ["local", "state", "country", "international"][index % 4],
  preferredLocations: [["Pune"], ["Mumbai", "Pune"], ["Bengaluru"], ["Delhi"]][index % 4],
  canContributeToCosts: index % 2 === 0,
  availability: "available",
  projects: [],
  role: "student",
  isDemo: true,
}));

const demoEvents = [
  { name: "Demo Green Future Hackathon", themes: ["Climate tech", "Sustainability"], requiredSkills: ["React", "Node.js"] },
  { name: "Demo Campus Learning Challenge", themes: ["Education", "Accessibility"], requiredSkills: ["UI Design", "React"] },
  { name: "Demo Health Innovation Sprint", themes: ["Health tech", "Wellness"], requiredSkills: ["Python", "Data analysis"] },
  { name: "Demo Open Source Weekend", themes: ["Open source", "Developer tools"], requiredSkills: ["JavaScript", "Testing"] },
  { name: "Demo Smart City Buildathon", themes: ["Smart cities", "Internet of Things"], requiredSkills: ["C++", "Arduino"] },
];

async function upsertDemoStudent(studentData) {
  const existing = await Student.findOne({ email: studentData.email }).select("isDemo");
  if (existing && !existing.isDemo) {
    throw new Error(`Refusing to replace a non-demo student using ${studentData.email}.`);
  }

  return Student.findOneAndUpdate(
    { email: studentData.email },
    { $set: studentData },
    { returnDocument: "after", upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
}

async function upsertDemoHackathon(eventData, demoOwnerId, index) {
  const existing = await Hackathon.findOne({ name: eventData.name });
  if (existing && !existing.isDemo) {
    throw new Error(`Refusing to replace a non-demo hackathon named ${eventData.name}.`);
  }

  const startDate = new Date();
  startDate.setDate(startDate.getDate() + 21 + (index * 14));
  startDate.setHours(12, 0, 0, 0);
  const endDate = new Date(startDate);
  endDate.setDate(endDate.getDate() + 2);
  const registrationDeadline = new Date(startDate);
  registrationDeadline.setDate(registrationDeadline.getDate() - 7);

  return Hackathon.findOneAndUpdate(
    { name: eventData.name },
    {
      $set: {
        name: eventData.name,
        ...eventData,
        organizer: "Example Demo Organizer",
        description: "This is made-up sample data for testing the HackMatch project.",
        mode: index % 3 === 0 ? "online" : index % 3 === 1 ? "in-person" : "hybrid",
        city: ["", "Pune", "Bengaluru", "Delhi", "Mumbai"][index],
        state: ["", "Maharashtra", "Karnataka", "Delhi", "Maharashtra"][index],
        country: index === 0 ? "" : "India",
        startDate,
        endDate,
        teamSizeMin: 2,
        teamSizeMax: 5,
        registrationLink: `https://example.com/demo-hackathons/${index + 1}`,
        registrationDeadline,
        createdBy: demoOwnerId,
        source: "manual",
        status: "approved",
        isDemo: true,
      },
    },
    { returnDocument: "after", upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
}

try {
  await connectDatabase();
  await Promise.all([Student.init(), Hackathon.init()]);

  const students = [];
  for (const studentData of demoStudents) students.push(await upsertDemoStudent(studentData));

  for (const [index, eventData] of demoEvents.entries()) {
    await upsertDemoHackathon(eventData, students[0]._id, index);
  }

  console.log("Seed finished: 12 fake students and 5 approved fake hackathons are ready.");
} catch (error) {
  console.error(`Seed did not finish (${error.name}). Check the local database and demo data.`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
