import { GetCurrentAuthUserResponse } from "@workspace/api-zod";
import { db, usersTable } from "@workspace/db";
import { Router, type IRouter } from "express";
import * as oidc from "openid-client";
import { clearSession, createSession, getOidcConfig, getSessionId, SESSION_COOKIE, SESSION_TTL } from "../lib/auth";
import { appOrigin } from "../lib/origin";

const router: IRouter = Router();
const cookieOptions = { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/" };
function returnTo(value: unknown) {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.includes("\\") ? value : "/";
}
router.get("/auth/user", (req, res) => {
  res.set("Cache-Control", "no-store").json(GetCurrentAuthUserResponse.parse({ user: req.user ?? null }));
});
router.get("/login", async (req, res) => {
  const config = await getOidcConfig();
  const state = oidc.randomState(), nonce = oidc.randomNonce(), verifier = oidc.randomPKCECodeVerifier();
  for (const [key, value] of Object.entries({ state, nonce, code_verifier: verifier, return_to: returnTo(req.query.returnTo) })) {
    res.cookie(key, value, { ...cookieOptions, maxAge: 10 * 60 * 1000 });
  }
  res.redirect(oidc.buildAuthorizationUrl(config, {
    redirect_uri: `${appOrigin(req)}/api/callback`, scope: "openid email profile offline_access",
    code_challenge: await oidc.calculatePKCECodeChallenge(verifier), code_challenge_method: "S256",
    state, nonce, prompt: "login consent",
  }).href);
});
router.get("/callback", async (req, res) => {
  const { state, nonce, code_verifier: verifier } = req.cookies ?? {};
  if (!state || !nonce || !verifier) { res.redirect("/api/login"); return; }
  try {
    const tokens = await oidc.authorizationCodeGrant(await getOidcConfig(), new URL(req.originalUrl, appOrigin(req)), {
      pkceCodeVerifier: verifier, expectedNonce: nonce, expectedState: state, idTokenExpected: true,
    });
    const claims = tokens.claims();
    if (!claims?.sub || claims.email_verified === false) throw new Error("Invalid identity");
    const userData = {
      id: claims.sub,
      email: typeof claims.email === "string" ? claims.email : null,
      firstName: typeof claims.first_name === "string" ? claims.first_name : null,
      lastName: typeof claims.last_name === "string" ? claims.last_name : null,
      profileImageUrl: typeof claims.profile_image_url === "string" ? claims.profile_image_url : null,
    };
    await db.insert(usersTable).values(userData).onConflictDoUpdate({ target: usersTable.id, set: { ...userData, updatedAt: new Date() } });
    const sid = await createSession({ user: userData, access_token: tokens.access_token, refresh_token: tokens.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (tokens.expiresIn() ?? 3600) });
    res.cookie(SESSION_COOKIE, sid, { ...cookieOptions, maxAge: SESSION_TTL });
    const destination = returnTo(req.cookies.return_to);
    for (const name of ["state", "nonce", "code_verifier", "return_to"]) res.clearCookie(name, { path: "/" });
    res.redirect(destination);
  } catch {
    req.log.warn("Sign-in could not be completed");
    res.status(401).send('Sign-in could not be completed. <a href="/api/login">Try again</a>');
  }
});
router.get("/logout", async (req, res) => {
  await clearSession(res, getSessionId(req));
  res.redirect(oidc.buildEndSessionUrl(await getOidcConfig(), { client_id: process.env.REPL_ID!, post_logout_redirect_uri: new URL(returnTo(req.query.returnTo), appOrigin(req)).href }).href);
});
export default router;
