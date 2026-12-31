import mongoose from "mongoose";

export const connectDB = async () => {
  try {
    await mongoose.connect(
      process.env.MONGODB_URI as string
    );

    console.log(
      "✅ MongoDB Connected"
    );
  } catch {
    console.error("MongoDB connection failed. Check MONGODB_URI and network access.");

    process.exit(1);
  }
};
