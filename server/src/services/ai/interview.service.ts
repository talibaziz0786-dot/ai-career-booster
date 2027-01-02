import { askAI } from "../../lib/ai/ai-orchestrator.js";
import { randomUUID } from "node:crypto";
import { buildInterviewQuestionPrompt } from "../../prompts/interview-question.prompt.js";

import type { InterviewHistoryItem } from "../../interview/history/interview-history.types.js";
import type {
  InterviewType,
  InterviewDifficulty,
  InterviewLanguage,
} from "../../interview/types/interview.types.js";

export interface GenerateInterviewQuestionInput {
  userId: string;

  profession: string;

  role?: string;

  interviewType: InterviewType;

  skills: string[];

  customTopic?: string;

  difficulty: InterviewDifficulty;

  language: InterviewLanguage;

  history: InterviewHistoryItem[];
}

function cleanString(
  value: string
): string {
  return value.trim();
}

function cleanStringArray(
  values: string[]
): string[] {
  return [
    ...new Set(
      values
        .map(cleanString)
        .filter(Boolean)
    ),
  ];
}

export async function generateInterviewQuestion(
  data: GenerateInterviewQuestionInput
) {
  const userId =
    cleanString(data.userId);

  const profession =
    cleanString(data.profession);

  if (!userId) {
    throw new Error(
      "User ID is required."
    );
  }

  if (!profession) {
    throw new Error(
      "Profession is required."
    );
  }

  if (
    !Array.isArray(data.skills) ||
    data.skills.length === 0
  ) {
    throw new Error(
      "At least one skill is required."
    );
  }

  if (
    !Array.isArray(data.history)
  ) {
    throw new Error(
      "Interview history must be an array."
    );
  }

  const skills =
    cleanStringArray(
      data.skills
    );

  if (skills.length === 0) {
    throw new Error(
      "At least one valid skill is required."
    );
  }

  const focus = data.customTopic?.trim() || skills[data.history.length % skills.length];
  const relevantHistory = data.history.filter(item =>
    item.skill?.trim().toLocaleLowerCase() === focus.toLocaleLowerCase());
  const prompt = buildInterviewQuestionPrompt({
    profession: focus,
    role: undefined,
    customTopic: focus,
    interviewType: data.interviewType,
    skills,
    difficulty: data.difficulty,
    language: data.language,
    history: relevantHistory.map((h) => h.question),
  });

  const response = await askAI({ userId, prompt, module: "interview" });

  const parsed: unknown = response.json;
  if (!parsed || typeof parsed !== "object" || !("question" in parsed)
    || typeof parsed.question !== "string" || !("expectedAnswer" in parsed)
    || typeof parsed.expectedAnswer !== "string" || !("keyPoints" in parsed)
    || !Array.isArray(parsed.keyPoints) || !parsed.keyPoints.every((point: unknown) => typeof point === "string")) {
    throw new Error("AI returned an invalid interview question.");
  }

  return {
    id: randomUUID(),
    question: parsed.question,
    skill: focus,
    competencyId: "competencyId" in parsed && typeof parsed.competencyId === "string" ? parsed.competencyId : "general",
    competencyName: "competencyName" in parsed && typeof parsed.competencyName === "string" ? parsed.competencyName : skills[0],
    provider: response.provider,
    model: response.model,
    type: "technical",
    difficulty: data.difficulty,
    expectedAnswer: parsed.expectedAnswer,
    keyPoints: parsed.keyPoints,
  };
}
