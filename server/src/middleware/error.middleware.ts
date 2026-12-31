import { Request, Response, NextFunction } from "express";

/* ============================================================
   Middleware to handle 404 Not Found errors
============================================================ */

const notFound = (req: Request, res: Response, next: NextFunction) => {
  const error = new Error(`Not Found - ${req.originalUrl}`);
  res.status(404);
  next(error); // Pass the error to the next error handling middleware
};

/* ============================================================
   Centralized error handling middleware
============================================================ */

const errorHandler = (
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  // AI quota exceeded -> 429 with safe, actionable message
  if (
    (err as { code?: string }).code === "AI_QUOTA_EXCEEDED"
  ) {
    res.status(429).json({
      success: false,
      message:
        "Daily AI task limit reached. Please try again tomorrow or upgrade your plan.",
      code: "AI_QUOTA_EXCEEDED",
    });
    return;
  }

  // AI key resolution failure -> 500 with safe message
  if (
    (err as { code?: string }).code === "KEY_RESOLUTION_FAILED"
  ) {
    res.status(500).json({
      success: false,
      message:
        "Unable to process your AI provider key. Please re-save your key in Settings.",
      code: "KEY_RESOLUTION_FAILED",
    });
    return;
  }

  // Check if status code is already set, otherwise default to 500
  const statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  res.status(statusCode);

  res.json({
    message: err.message,
    // Stack trace sirf development environment mein dikhao for debugging
    stack: process.env.NODE_ENV === "production" ? "🥞" : err.stack,
  });
};

export { notFound, errorHandler };