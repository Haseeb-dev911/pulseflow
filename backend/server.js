import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { createServer } from "http";
import app from "./app.js";
import { connectDB } from "./src/config/db.config.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, ".env") });

process.on("SIGINT", () => {
  console.log("\nServer interrupted (SIGINT). Shutting down...");
  process.exit(0);
});

process.on("unhandledRejection", (err) => {
  console.error("\nUnhandled Promise Rejection — shutting down:", err);
  process.exit(1);
});

const port = process.env.PORT || 5000;

async function startServer() {
  await connectDB();

  const httpServer = createServer(app);

  httpServer.listen(port, "0.0.0.0", () => {
    console.log(`PulseFlow backend server running on http://localhost:${port}`);
  });
}

startServer();
