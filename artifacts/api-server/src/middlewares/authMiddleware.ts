import type { AuthUser } from "@workspace/api-zod";
import type { NextFunction, Request, Response } from "express";
import * as oidc from "openid-client";
import { clearSession, getOidcConfig, getSession, getSessionId, updateSession } from "../lib/auth";

declare global {
  namespace Express {
    interface User extends AuthUser {}
    interface Request {
      user?: User;
      isAuthenticated(): this is Request & { user: User };
    }
  }
}
export async function authMiddleware(req: Request, res: Response, next: NextFunction) {
  req.isAuthenticated = function(this: Request) { return !!this.user; } as Request["isAuthenticated"];
  const sid = getSessionId(req);
  if (!sid) { next(); return; }
  const session = await getSession(sid);
  if (!session?.user?.id) { await clearSession(res, sid); next(); return; }
  const now = Math.floor(Date.now() / 1000);
  if (session.expires_at && session.expires_at <= now) {
    try {
      if (!session.refresh_token) throw new Error("Session expired");
      const tokens = await oidc.refreshTokenGrant(await getOidcConfig(), session.refresh_token);
      session.access_token = tokens.access_token;
      session.refresh_token = tokens.refresh_token ?? session.refresh_token;
      session.expires_at = now + (tokens.expiresIn() ?? 3600);
      await updateSession(sid, session);
    } catch { await clearSession(res, sid); next(); return; }
  }
  req.user = session.user;
  next();
}
