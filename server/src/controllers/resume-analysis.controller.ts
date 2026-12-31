import { respondToAIError } from "../middleware/ai-error.js";
import type {
Response,
} from "express";

import type {
AuthRequest,
} from "../middleware/auth.middleware.js";

import {
analyzeResumeAI,
} from "../services/ai/resume-analysis.service.js";

export const analyzeResumeController =
async (
req: AuthRequest,
res: Response
) => {
try {
if (!req.user) {
return res.status(401).json({
success: false,
message:
"Authentication required.",
});
}

  const {
    resumeText,
    language = "english",
  } = req.body;

  if (
    typeof resumeText !== "string" ||
    !resumeText.trim()
  ) {
    return res.status(400).json({
      success: false,
      message:
        "Resume text is required.",
    });
  }

  const analysis =
    await analyzeResumeAI(
      req.user.id,
      resumeText,
      language
    );

  return res.status(200).json({
    success: true,
    message:
      "Resume analyzed successfully.",
    analysis,
  });
} catch (error) {
    if (respondToAIError(res, error)) return;
    const err = error as { code?: string; message?: string };

    if (err.code === "AI_QUOTA_EXCEEDED") {
      return res.status(429).json({
        success: false,
        message:
          "Daily AI task limit reached. Please try again tomorrow or upgrade your plan.",
        code: "AI_QUOTA_EXCEEDED",
      });
    }

    if (err.code === "KEY_RESOLUTION_FAILED") {
      return res.status(500).json({
        success: false,
        message:
          "Unable to process your AI provider key. Please re-save your key in Settings.",
        code: "KEY_RESOLUTION_FAILED",
      });
    }

    console.error(
      "Resume Analysis Controller Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Resume analysis failed.",
    });
  }

};