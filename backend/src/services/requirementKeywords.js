import { cleanSkillLabels, skillComparisonKey } from "../utils/skills.js";

// Add or tune project patterns here. Each entry is intentionally small and easy to review.
export const requirementKeywordEntries = [
  { keywords: ["login", "log in", "signup", "sign up", "authentication", "jwt", "password"], skills: ["Authentication", "JWT", "bcrypt"], roles: ["Backend"], reason: "A login feature usually needs authentication and secure password storage." },
  { keywords: ["chat", "messaging", "message", "real time", "realtime", "notification"], skills: ["Node.js", "WebSockets"], roles: ["Backend"], reason: "Live messaging needs a server that can deliver updates quickly." },
  { keywords: ["dashboard", "chart", "analytics", "graph", "progress"], skills: ["React", "Charts"], roles: ["Frontend", "Data"], reason: "A progress dashboard needs clear charts and a usable interface." },
  { keywords: ["database", "store data", "records", "save data", "data storage"], skills: ["MongoDB", "Database design"], roles: ["Database"], reason: "Saved records need a database and a clear data structure." },
  { keywords: ["api", "rest api", "restful", "endpoint"], skills: ["REST API", "Express.js"], roles: ["Backend"], reason: "An API connects the interface to the project’s data and actions." },
  { keywords: ["website", "web app", "web application", "portal", "web page"], skills: ["React", "HTML", "CSS"], roles: ["Frontend"], reason: "A web project needs a responsive interface built for browsers." },
  { keywords: ["mobile app", "android", "ios", "phone app"], skills: ["React Native"], roles: ["Mobile"], reason: "A phone app needs layouts and behavior designed for mobile devices." },
  { keywords: ["machine learning", "prediction", "predict", "model", "recommendation", "recommend"], skills: ["Python", "Machine Learning"], roles: ["ML/AI"], reason: "Predictions and recommendations need data and a trained model." },
  { keywords: ["image", "computer vision", "vision", "ocr", "recognition"], skills: ["Python", "Computer Vision"], roles: ["ML/AI"], reason: "Image understanding often uses computer vision and image processing." },
  { keywords: ["nlp", "text analysis", "chatbot", "natural language", "sentiment"], skills: ["Python", "NLP"], roles: ["ML/AI"], reason: "Understanding text benefits from language processing tools." },
  { keywords: ["payment", "checkout", "transaction", "billing"], skills: ["Payment Integration"], roles: ["Backend"], reason: "Payments need secure transaction handling and clear checkout states." },
  { keywords: ["map", "location", "gps", "mapping", "nearby"], skills: ["Maps API"], roles: ["Frontend", "Mobile"], reason: "Location features need map data and clear location controls." },
  { keywords: ["search", "filter", "find items", "sort results"], skills: ["Search"], roles: ["Backend", "Frontend"], reason: "Search and filters need useful matching rules and controls." },
  { keywords: ["upload", "file", "image upload", "document upload", "attachment"], skills: ["File Upload", "Cloud Storage"], roles: ["Backend"], reason: "Uploaded files need safe handling and reliable storage." },
  { keywords: ["email", "otp", "one time password", "verification code"], skills: ["Email Service"], roles: ["Backend"], reason: "Email and verification codes need a dependable delivery flow." },
  { keywords: ["admin panel", "admin dashboard", "user roles", "permissions", "role based"], skills: ["Role-based access"], roles: ["Backend", "Frontend"], reason: "Admin tools need permissions that match each user’s role." },
  { keywords: ["responsive", "ui", "design", "ux", "prototype", "wireframe"], skills: ["UI/UX", "Figma"], roles: ["UI/UX"], reason: "A clear design helps people understand and use the product." },
  { keywords: ["testing", "test cases", "bug", "quality assurance", "qa"], skills: ["Testing"], roles: ["Testing"], reason: "Testing helps catch problems before people use the project." },
  { keywords: ["deploy", "hosting", "docker", "cloud", "ci/cd", "pipeline"], skills: ["Docker", "CI/CD"], roles: ["DevOps"], reason: "Deployment needs a repeatable way to package and run the app." },
  { keywords: ["iot", "sensor", "arduino", "microcontroller", "embedded"], skills: ["IoT", "Embedded C"], roles: ["Hardware"], reason: "Connected devices need code that reads sensors and controls hardware." },
  { keywords: ["blockchain", "smart contract", "solidity", "web3", "crypto"], skills: ["Solidity", "Blockchain"], roles: ["Backend"], reason: "A blockchain feature needs contract logic and careful transaction handling." },
  { keywords: ["game", "unity", "gameplay", "level design", "3d game"], skills: ["Unity", "C#"], roles: ["Game Dev"], reason: "A game needs gameplay code and a playable scene or level." },
  { keywords: ["presentation", "pitch", "demo", "showcase", "slides"], skills: ["Presentation"], roles: ["Presentation"], reason: "A focused demo makes the project easier to understand and evaluate." },
  { keywords: ["data cleaning", "csv", "excel", "spreadsheet", "dataset"], skills: ["Python", "Pandas"], roles: ["Data"], reason: "Preparing a dataset makes later analysis more reliable." },
  { keywords: ["sql", "mysql", "postgres", "postgresql", "relational database"], skills: ["SQL"], roles: ["Database"], reason: "Structured records benefit from tables and well-designed queries." },
  { keywords: ["react", "reactjs", "component"], skills: ["React"], roles: ["Frontend"], reason: "Reusable interface components help keep the web app consistent." },
  { keywords: ["node.js", "nodejs", "express.js", "server side", "backend server"], skills: ["Node.js", "Express.js"], roles: ["Backend"], reason: "Server-side code handles requests and connects the app to its data." },
  { keywords: ["css", "styling", "visual design", "layout"], skills: ["CSS", "UI/UX"], roles: ["Frontend", "UI/UX"], reason: "Consistent styling makes the interface easier to scan and use." },
  { keywords: ["accessibility", "screen reader", "keyboard navigation"], skills: ["Accessibility"], roles: ["Frontend", "Testing"], reason: "Accessible controls help more people use the application." },
  { keywords: ["calendar", "schedule", "booking", "appointment"], skills: ["Date and Time Handling"], roles: ["Frontend", "Backend"], reason: "Scheduling features need clear time selection and conflict checks." },
  { keywords: ["team collaboration", "collaborate", "shared workspace", "project management"], skills: ["Collaboration Tools"], roles: ["Product", "Frontend"], reason: "Shared work needs clear ownership and collaboration flows." },
  { keywords: ["survey", "questionnaire", "feedback form", "poll"], skills: ["Form Design", "Data Analysis"], roles: ["Frontend", "Data"], reason: "Collecting answers needs simple forms and useful summaries." },
  { keywords: ["recommendation system", "suggest", "personalized", "matching"], skills: ["Recommendation Systems", "Machine Learning"], roles: ["ML/AI", "Backend"], reason: "Personalized suggestions need ranking rules and relevant data." },
  { keywords: ["security", "encryption", "privacy", "secure data"], skills: ["Cybersecurity", "Encryption"], roles: ["Backend", "Testing"], reason: "Sensitive information needs careful access and protection." },
  { keywords: ["translation", "multilingual", "language support", "localization"], skills: ["Internationalization"], roles: ["Frontend", "Product"], reason: "Multiple languages need adaptable text and layouts." },
  { keywords: ["voice", "speech", "audio", "transcription"], skills: ["Speech Recognition", "Audio Processing"], roles: ["ML/AI"], reason: "Voice features need audio capture and speech processing." },
  { keywords: ["video", "streaming", "live stream", "camera"], skills: ["Video Processing"], roles: ["Backend", "Frontend"], reason: "Video features need reliable capture, transfer, or playback." },
  { keywords: ["inventory", "stock", "product catalog", "warehouse"], skills: ["Inventory Management", "Database design"], roles: ["Backend", "Database"], reason: "Inventory tools need accurate item records and stock updates." },
  { keywords: ["education", "learning app", "course", "student portal"], skills: ["Learning Platforms"], roles: ["Product", "Frontend"], reason: "Learning tools need clear course content and student progress." },
  { keywords: ["health", "medical", "patient", "wellness"], skills: ["Health Data Privacy"], roles: ["Product", "Backend"], reason: "Health projects need careful handling of personal information." },
  { keywords: ["environment", "climate", "sustainability", "pollution"], skills: ["Data Analysis", "Visualization"], roles: ["Data", "Product"], reason: "Environmental projects can use data to show change and impact." },
  { keywords: ["automation", "workflow", "automate", "task queue"], skills: ["Workflow Automation"], roles: ["Backend", "Product"], reason: "Automation needs reliable steps and clear failure handling." },
  { keywords: ["open source", "contribution", "repository", "git"], skills: ["Git", "GitHub"], roles: ["Product", "Testing"], reason: "Shared code needs version control and a contribution workflow." },
  { keywords: ["finance", "budget", "expense", "money tracking"], skills: ["Financial Data Analysis"], roles: ["Data", "Backend"], reason: "Financial tracking needs accurate calculations and records." },
];

const escaped = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function hasWholePhrase(text, phrase) {
  const pattern = escaped(phrase.trim().toLowerCase()).replace(/\s+/g, "\\s+");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${pattern}($|[^\\p{L}\\p{N}])`, "u").test(text);
}

export function suggestRequirementsFromKeywords(description) {
  const text = String(description || "").toLowerCase();
  const skillScores = new Map();
  const roleScores = new Map();
  for (const entry of requirementKeywordEntries) {
    const matches = entry.keywords.filter((keyword) => hasWholePhrase(text, keyword));
    if (!matches.length) continue;
    const score = matches.length;
    for (const name of cleanSkillLabels(entry.skills)) {
      const key = skillComparisonKey(name);
      const existing = skillScores.get(key);
      if (existing) existing.score += score;
      else skillScores.set(key, { name, score, reason: entry.reason });
    }
    for (const name of entry.roles) {
      const existing = roleScores.get(name);
      if (existing) existing.score += score;
      else roleScores.set(name, { name, score, reason: entry.reason });
    }
  }
  const rank = (a, b) => b.score - a.score || a.name.localeCompare(b.name);
  const skills = [...skillScores.values()].sort(rank).slice(0, 12).map(({ name, reason }) => ({ name, reason }));
  let roles = [...roleScores.values()].sort(rank).slice(0, 6).map(({ name, reason }) => ({ name, reason }));
  if (!skills.length && !roles.length) {
    const reason = "No specific keywords were found. Describe features such as login, chat or dashboard for better suggestions.";
    roles = ["Frontend", "Backend", "Database"].map((name) => ({ name, reason }));
  }
  return { skills, roles };
}
