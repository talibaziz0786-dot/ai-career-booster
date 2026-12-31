import { type RequestHandler } from "express";

export const crossSiteCookies = process.env.NODE_ENV === "production" && process.env.AUTH_COOKIE_CROSS_SITE === "true";

export const requireTrustedCookieOrigin: RequestHandler = (req, res, next) => {
  if (!crossSiteCookies) { next(); return; }
  const allowed = (process.env.CORS_ORIGINS ?? "").split(",").map(s => s.trim()).filter(Boolean);
  if (!req.get("Origin") || !allowed.includes(req.get("Origin") ?? "")) {
    res.status(403).json({ success: false, message: "Untrusted request origin." }); return;
  }
  next();
};
