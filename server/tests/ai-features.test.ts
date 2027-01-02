import { describe, it, expect, vi, beforeEach } from "vitest";
const m = vi.hoisted(() => ({ post: vi.fn(), reserve: vi.fn(), commit: vi.fn(), create: vi.fn() }));
vi.mock("../src/services/user-ai-provider.service.js", () => ({
  getUserAIProviderSettings: async () => ({ configured: true, provider: "openai" }),
  resolveUserProviderApiKeys: async () => ({ openai: "test-user-key" }),
}));
vi.mock("../src/lib/ai/ai-usage.service.js", () => ({
  assertAIQuota: m.reserve, assertFreeTaskQuota: m.reserve, commitAIUsage: m.commit, releaseAIQuota: vi.fn(),
}));
vi.mock("../src/lib/ai/utils/AIHttpClient.js", () => ({ aiHttp: { post: m.post } }));
vi.mock("../src/models/linkedin.model.js", () => ({ default: { create: m.create } }));

import { buildResume } from "../src/services/ai/resume-builder/services/resume-builder-ai.service.js";
import { analyzeResumeAI } from "../src/services/ai/resume-analysis.service.js";
import { generateInterview } from "../src/services/ai/interview/interview-ai.service.js";
import { generateInterviewAnswer } from "../src/services/ai/interview-answer.service.js";
import { evaluateInterviewAnswer } from "../src/services/ai/interview-evaluation.service.js";
import { generateInterviewFeedback } from "../src/services/ai/interview-feedback.service.js";
import { generateInterviewQuestion } from "../src/services/ai/interview.service.js";
import { generateCareerIntelligence } from "../src/services/ai/career-intelligence.service.js";
import { runRecruiterSimulation } from "../src/services/ai/recruiter-simulation.service.js";
import { optimizeLinkedInProfile } from "../src/services/linkedin/linkedin-optimizer.service.js";

const fixture = {
  professionalSummary: "Summary", atsOptimizedSkills: ["TS"], experienceBulletPoints: ["Built apps"],
  projectDescriptions: [], achievementSuggestions: [], resumeKeywords: [], recruiterImpression: "Good",
  overallScore: 80, atsScore: 75, summary: "Summary", strengths: ["TS"], weaknesses: [],
  missingSkills: [], recommendedSkills: [], experienceLevel: "mid", careerSuggestions: [],
  keywordSuggestions: [], improvementPlan: [], profession: "Engineer", skills: ["TS"], careerAdvice: "Practice",
  questions: [{ id: "q1", question: "Explain TS", type: "technical", difficulty: "medium", expectedAnswer: "Types", keyPoints: ["Types"] }],
  question: "Explain TS", expectedAnswer: "Types", keyPoints: ["Types"],
  optimizedHeadline: "Engineer", optimizedSummary: "Developer", optimizedSkills: ["TS"], recruiterKeywords: [],
  atsKeywords: [], profileScore: 80, improvements: [], seoSuggestions: [], networkingTips: [], callToAction: "Connect",
};
beforeEach(() => {
  vi.clearAllMocks();
  m.reserve.mockResolvedValue({ id: "r", userId: "u", field: "atsToday", used: 1, limit: 10, remaining: 9, resetAt: new Date() });
  m.post.mockResolvedValue({ status: 200, data: { choices: [{ message: { content: JSON.stringify(fixture) } }] } });
});
describe("AI service smoke tests with mocked provider", () => {
  it("uses the custom interview subject even when the category differs", async () => {
    const result = await generateInterviewQuestion({
      userId: "u", profession: "React", customTopic: "Urdu", skills: ["Urdu"],
      interviewType: "skill", difficulty: "intermediate", language: "hindi", history: [],
    });
    expect(result.skill).toBe("Urdu");
    expect(m.post.mock.calls[0][1].messages[1].content).toContain("Custom Topic: Urdu");
    expect(m.post.mock.calls[0][1].messages[1].content).not.toContain("React");
  });
  const input = { userId: "u", profession: "Engineer", role: "Developer", interviewType: "skill" as const,
    difficulty: "intermediate" as const, language: "english" as const, skill: "TS", currentSkill: "TS",
    question: "Explain TS", answer: "Types", previousQuestions: [], previousScores: [],
    previousWeaknesses: [], previousStrengths: [] };
  it("runs resume builder and ATS analysis", async () => {
    expect(await buildResume("u", "Engineer with TS")).toMatchObject({ professionalSummary: "Summary" });
    expect(await analyzeResumeAI("u", "Engineer with TS")).toMatchObject({ atsScore: 75 });
  });
  it("runs interview generation, answers, evaluation and feedback", async () => {
    expect((await generateInterview("u", "Engineer", ["TS"], "mid", "medium")).questions).toHaveLength(1);
    expect(await generateInterviewAnswer(input)).toMatchObject({ provider: "openai" });
    expect(await evaluateInterviewAnswer(input)).toMatchObject({ provider: "openai" });
    expect(await generateInterviewFeedback({ userId: "u", questions: ["Q"], answers: ["A"], skills: ["TS"], language: "english" }))
      .toMatchObject({ overallScore: 80 });
    expect(await generateInterviewQuestion({ userId: "u", profession: "Engineer", interviewType: "skill",
      skills: ["TS"], difficulty: "intermediate", language: "english", history: [] })).toMatchObject({ question: "Explain TS" });
  });
  it("runs career intelligence and recruiter simulation", async () => {
    expect(await generateCareerIntelligence("u", "unused", "Engineer with TS")).toMatchObject({ careerAdvice: "Practice" });
    expect(await runRecruiterSimulation("u", { resumeAnalysis: {}, interviewAnalysis: {}, careerProfile: {} })).toMatchObject({ overallScore: 80 });
  });
  it("optimizes and stores LinkedIn output for the requesting user", async () => {
    const profile = { fullName: "Test", headline: "Engineer", currentRole: "Engineer", yearsOfExperience: 2,
      location: "Remote", industry: "Software", targetRole: "Developer", summary: "Engineer", skills: ["TS"], achievements: [] };
    expect(await optimizeLinkedInProfile({ profile }, "u")).toMatchObject({ profileScore: 80 });
    expect(m.create).toHaveBeenCalledWith(expect.objectContaining({ user: "u" }));
  });
});
