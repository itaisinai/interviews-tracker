import type { Request, Response } from "express";

import { buildGmailCallbackRedirect } from "../services/gmail/gmail-service.js";

/** GET /api/gmail/callback: Google's redirect target, mounted before authentication. */
export function gmailCallbackHandler(request: Request, response: Response) {
  const { code, state, error } = request.query;
  response.redirect(
    buildGmailCallbackRedirect({
      code: typeof code === "string" ? code : undefined,
      state: typeof state === "string" ? state : undefined,
      error: typeof error === "string" ? error : undefined,
    })
  );
}
