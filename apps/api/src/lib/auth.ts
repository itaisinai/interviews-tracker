import type { NextFunction, Request, Response } from "express";
import { createRemoteJWKSet, type JWTPayload, jwtVerify } from "jose";

import { getDevModeUserEmail, isDevModeEnabled } from "./dev-mode.js";
import { logger } from "./logger.js";

declare module "express-serve-static-core" {
  interface Request {
    auth?: {
      email: string;
    };
  }
}

const bearerPrefix = "Bearer ";
let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;

function normalizeDomain(domain: string) {
  return domain
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
}

/**
 * Who may use the API: the ALLOWED_EMAILS list plus the owner (ALLOWED_EMAIL).
 * With neither set the list is empty and everyone is refused; dev mode never reaches this check.
 */
function getAllowedEmails() {
  return new Set(
    [...(process.env.ALLOWED_EMAILS?.split(",") ?? []), process.env.ALLOWED_EMAIL ?? ""]
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean)
  );
}

/** Values of the direct or namespaced `email_verified` claim. */
function getEmailVerifiedClaims(payload: JWTPayload) {
  return Object.entries(payload)
    .filter(([key]) => key === "email_verified" || key.endsWith("/email_verified"))
    .map(([, value]) => String(value).toLowerCase());
}

function denyAccess(response: Response) {
  // The web app shows its access-denied screen for this code, unlike other 403 responses
  response.status(403).json({ message: "Access denied", code: "ACCESS_DENIED" });
}

function getAuthConfig() {
  const domain = process.env.AUTH0_DOMAIN;
  const audience = process.env.AUTH0_AUDIENCE;

  if (!domain || !audience) {
    return undefined;
  }

  const normalizedDomain = normalizeDomain(domain);

  return {
    audience,
    allowedEmails: getAllowedEmails(),
    requireVerifiedEmail: process.env.AUTH_REQUIRE_VERIFIED_EMAIL?.trim().toLowerCase() === "true",
    issuer: `https://${normalizedDomain}/`,
    jwksUrl: new URL(`https://${normalizedDomain}/.well-known/jwks.json`),
  };
}

function getStringClaim(payload: JWTPayload, key: string) {
  const claim = payload[key];
  return typeof claim === "string" ? claim : undefined;
}

function getEmail(payload: JWTPayload) {
  const directEmail = getStringClaim(payload, "email");

  if (directEmail) {
    return directEmail;
  }

  const namespacedEmail = Object.entries(payload).find(
    ([key, value]) => key.endsWith("/email") && typeof value === "string"
  );
  return typeof namespacedEmail?.[1] === "string" ? namespacedEmail[1] : undefined;
}

export async function requireAuth(request: Request, response: Response, next: NextFunction) {
  // Dev mode bypass - check FIRST before Auth0 validation
  if (isDevModeEnabled()) {
    const devEmail = getDevModeUserEmail();
    logger.info("authentication_dev_mode", {
      devEmail,
      path: request.path,
      method: request.method,
    });
    request.auth = { email: devEmail };
    next();
    return;
  }

  const config = getAuthConfig();

  if (!config) {
    logger.warn("authentication_failed", { reason: "auth_not_configured" });
    response.status(401).json({ message: "Auth0 API auth is not configured" });
    return;
  }

  const authorization = request.header("Authorization");

  if (!authorization?.startsWith(bearerPrefix)) {
    logger.warn("authentication_failed", { reason: "missing_bearer_token" });
    response.status(401).json({ message: "Missing bearer token" });
    return;
  }

  const token = authorization.slice(bearerPrefix.length).trim();

  if (!token) {
    logger.warn("authentication_failed", { reason: "empty_bearer_token" });
    response.status(401).json({ message: "Missing bearer token" });
    return;
  }

  try {
    jwks ??= createRemoteJWKSet(config.jwksUrl);
    const { payload } = await jwtVerify(token, jwks, {
      audience: config.audience,
      issuer: config.issuer,
    });
    const email = getEmail(payload)?.trim().toLowerCase();

    if (!email) {
      logger.warn("authentication_failed", { reason: "missing_email_claim" });
      denyAccess(response);
      return;
    }

    const verified = getEmailVerifiedClaims(payload);
    if (verified.includes("false") || (config.requireVerifiedEmail && !verified.includes("true"))) {
      logger.warn("authentication_failed", { reason: "email_not_verified", email });
      denyAccess(response);
      return;
    }

    if (!config.allowedEmails.has(email)) {
      logger.warn("authentication_failed", { reason: "email_not_in_allowlist", email });
      denyAccess(response);
      return;
    }

    request.auth = { email };
    next();
  } catch (error) {
    logger.error("authentication_failed", error, { reason: "jwt_verification_failed" });
    response.status(401).json({ message: "Invalid bearer token" });
    return;
  }
}
