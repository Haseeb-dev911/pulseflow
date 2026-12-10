import express from "express";
import mongoose from "mongoose";

const mainRouter = express.Router();

mainRouter.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "PulseFlow API server is running.",
    payload: {
      service: "pulseflow-backend",
      environment: process.env.NODE_ENV || "development",
    },
  });
});

mainRouter.get("/health", (req, res) => {
  const readyStateMap = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting",
  };

  res.status(200).json({
    success: true,
    message: "Health check passed.",
    payload: {
      uptimeSeconds: Math.floor(process.uptime()),
      database: readyStateMap[mongoose.connection.readyState] || "unknown",
    },
  });
});

// Future PulseFlow module routers will be mounted here:
// mainRouter.use("/api/auth", authRouter);
// mainRouter.use("/api/workspaces", workspaceRouter);
// mainRouter.use("/api/spaces", spaceRouter);
// mainRouter.use("/api/lists", listRouter);
// mainRouter.use("/api/tasks", taskRouter);

export default mainRouter;
