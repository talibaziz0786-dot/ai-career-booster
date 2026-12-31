import { AsyncLocalStorage } from "node:async_hooks";
import type { RequestHandler, Response } from "express";

const responses = new AsyncLocalStorage<Response>();
export const aiResponseContext: RequestHandler = (_req, res, next) => {
  responses.run(res, next);
};
export function setAICredentialSource(source: string) {
  responses.getStore()?.setHeader("X-AI-Credential-Source", source);
}
