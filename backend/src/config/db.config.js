import mongoose from "mongoose";

export async function connectDB() {
  const mongoUri = process.env.MONGODB_URI?.trim();

  if (!mongoUri) {
    console.warn(
      "[MongoDB] MONGODB_URI is not set in backend/.env. Skipping DB connection until provided."
    );
    return null;
  }

  try {
    const connection = await mongoose.connect(mongoUri);
    console.log(
      `[MongoDB] Connected to Atlas host: ${connection.connection.host}`
    );
    return connection;
  } catch (error) {
    console.error("[MongoDB] Connection failed:", error.message);
    process.exit(1);
  }
}
