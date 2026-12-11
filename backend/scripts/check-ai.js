import "dotenv/config";
import { runAICheck } from "../src/services/aiDiagnostics.js";

process.exitCode = await runAICheck();
