import type { Request } from "express";

export function appOrigin(req: Request) {
  const host = req.get("x-forwarded-host")?.split(",")[0]?.trim() ?? req.get("host");
  if (!host || !/^[a-zA-Z0-9.:-]+$/.test(host)) throw new Error("Invalid request origin");
  const protocol = req.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https" || req.secure ? "https" : "http";
  return `${protocol}://${host}`;
}
