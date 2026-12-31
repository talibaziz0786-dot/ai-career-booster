import { Router } from "express";
import { authMiddleware, type AuthRequest } from "../middleware/auth.middleware.js";
import { respondToAIError } from "../middleware/ai-error.js";
import { askAI } from "../lib/ai/ai-orchestrator.js";
import CoverLetter from "../models/cover-letter.model.js";
import { isValidObjectId } from "mongoose";
import PDFDocument from "pdfkit";
import { Document, Packer, Paragraph } from "docx";

const router = Router();
router.use(authMiddleware);
const text = (value: unknown): value is string => typeof value === "string" && value.length <= 4000;
const list = (value: unknown): value is string[] => Array.isArray(value) && value.length <= 50 && value.every(text);

router.post("/generate", async (req: AuthRequest, res) => {
  const d = req.body?.data;
  if (!req.user || !d || !text(d.fullName) || !text(d.companyName) || !text(d.jobTitle)
    || !d.fullName.trim() || !d.companyName.trim() || !d.jobTitle.trim()
    || !text(d.experience) || !list(d.skills) || !list(d.projects) || !list(d.achievements)
    || !["professional", "friendly", "executive"].includes(d.tone)
    || !["english", "hindi", "hinglish"].includes(d.language)
    || !text(d.hiringManager)) {
    res.status(400).json({ success: false, message: "Invalid cover letter details." }); return;
  }
  try {
    const input = { fullName: d.fullName, companyName: d.companyName, jobTitle: d.jobTitle,
      experience: d.experience, skills: d.skills, projects: d.projects, achievements: d.achievements,
      hiringManager: d.hiringManager, tone: d.tone, language: d.language };
    const response = await askAI({ userId: req.user.id, module: "cover-letter",
      prompt: 'Write a factual cover letter using only the supplied details. Return JSON with title, greeting, introduction, body, closing, signature, recruiterScore (number), atsKeywords (strings), improvements (strings). Input: ' + JSON.stringify(input) });
    const result = response.json;
    if (!result || typeof result !== "object" || Array.isArray(result)) throw new Error("Invalid cover letter response.");
    const r = result as Record<string, unknown>;
    if (!["title","greeting","introduction","body","closing","signature"].every(k => typeof r[k] === "string")
      || typeof r.recruiterScore !== "number" || !list(r.atsKeywords) || !list(r.improvements)) throw new Error("Invalid cover letter response.");
    const doc = await CoverLetter.create({ user: req.user.id, companyName: d.companyName, jobTitle: d.jobTitle, result: r });
    res.json({ success: true, message: "Cover letter generated.", data: r, id: doc.id });
  } catch (error) {
    if (respondToAIError(res, error)) return;
    res.status(500).json({ success: false, message: "Unable to generate cover letter." });
  }
});
router.get("/history", async (req: AuthRequest, res) => {
  const rows = await CoverLetter.find({ user: req.user?.id }).sort({ createdAt: -1 }).limit(100).lean();
  res.json({ success: true, data: rows.map(row => ({ id: row._id, companyName: row.companyName,
    jobTitle: row.jobTitle, createdAt: row.createdAt, result: row.result })) });
});
router.get("/:id/:format", async (req: AuthRequest, res) => {
  const { id, format } = req.params;
  if (typeof id !== "string" || !isValidObjectId(id) || (format !== "pdf" && format !== "docx")) {
    res.sendStatus(400); return;
  }
  const row = await CoverLetter.findOne({ _id: id, user: req.user?.id }).lean();
  if (!row) { res.sendStatus(404); return; }
  const result: unknown = row.result;
  if (!result || typeof result !== "object") { res.sendStatus(500); return; }
  const lines = ["greeting", "introduction", "body", "closing", "signature"]
    .map(key => key in result ? Reflect.get(result, key) : "")
    .filter((value): value is string => typeof value === "string" && !!value);
  res.attachment("cover-letter." + format);
  if (format === "pdf") {
    res.type("application/pdf");
    const pdf = new PDFDocument({ margin: 60 });
    pdf.pipe(res);
    for (const line of lines) pdf.fontSize(11).text(line).moveDown();
    pdf.end();
  } else {
    const doc = new Document({ sections: [{ children: lines.map(line => new Paragraph(line)) }] });
    res.type("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    res.send(await Packer.toBuffer(doc));
  }
});
router.delete("/:id", async (req: AuthRequest, res) => {
  if (!isValidObjectId(req.params.id)) { res.sendStatus(400); return; }
  const row = await CoverLetter.findOneAndDelete({ _id: req.params.id, user: req.user?.id });
  res.status(row ? 200 : 404).json({ success: !!row });
});
router.post("/:id/duplicate", async (req: AuthRequest, res) => {
  if (!isValidObjectId(req.params.id)) { res.sendStatus(400); return; }
  const row = await CoverLetter.findOne({ _id: req.params.id, user: req.user?.id }).lean();
  if (!row) { res.sendStatus(404); return; }
  const copy = await CoverLetter.create({ user: req.user?.id, companyName: row.companyName, jobTitle: row.jobTitle, result: row.result });
  res.json({ success: true, id: copy.id });
});
export default router;
