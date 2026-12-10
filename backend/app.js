import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import fs from "fs";
import cors from "cors";
import morgan from "morgan";
import cookieParser from "cookie-parser";

import mainRouter from "./src/app/main.routes.js";
import { AppError } from "./src/error/App.Error.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, ".env") });

const app = express();

app.use(morgan("dev"));
app.use(cookieParser(process.env.COOKIE_SECRET));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const allowedOrigins = [
  process.env.CLIENT_URL || "http://localhost:3000",
];

app.use(
  cors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
    credentials: true,
  })
);

app.use("/", mainRouter);

app.use((req, res, next) => {
  next(new AppError(`Route not found: ${req.originalUrl}`, 404));
});

app.use((err, req, res, next) => {
  console.error("GLOBAL ERROR HANDLER:", err);
  try {
    fs.appendFileSync(
      "error.log",
      JSON.stringify({
        timestamp: new Date().toISOString(),
        message: err.message,
        stack: err.stack,
        errors: err.errors || [],
      }) + "\n"
    );
  } catch (fsErr) {
    console.error("Failed to write to error.log:", fsErr);
  }

  return res.status(err.statusCode || 500).json({
    success: false,
    message: err.message || "Internal Server Error",
    errors: err.errors || [],
    payload: null,
  });
});

export default app;
