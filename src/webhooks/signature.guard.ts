import { CanActivate, ExecutionContext, Injectable, Logger } from "@nestjs/common";
import { createHmac, timingSafeEqual } from "crypto";
import { Request } from "express";

/**
 * Verify the webhook is really from the provider, BEFORE anything else happens.
 *
 * An endpoint that writes to a ledger on an unauthenticated POST is a far bigger
 * problem than double counting. Anyone who knows the URL could mark payouts as paid.
 *
 * NOTE the use of req.rawBody. The signature is computed over the EXACT BYTES the
 * provider sent. Re-serialising the parsed object with JSON.stringify can reorder keys
 * or change spacing, and the signature then fails for no visible reason. This is the
 * single most common webhook bug.
 */
@Injectable()
export class SignatureGuard implements CanActivate {
  private readonly log = new Logger(SignatureGuard.name);

  canActivate(ctx: ExecutionContext): boolean {
    const secret = process.env.WEBHOOK_SECRET;
    if (!secret) {
      this.log.warn("WEBHOOK_SECRET unset, skipping verification (dev only)");
      return true;
    }

    const req = ctx.switchToHttp().getRequest<Request & { rawBody?: Buffer }>();
    const sent = req.headers["x-signature"];
    if (typeof sent !== "string" || !req.rawBody) return false;

    const expected = createHmac("sha256", secret).update(req.rawBody).digest("hex");

    // Constant-time compare. A normal === leaks how much of the signature matched,
    // one byte at a time, to anyone who can measure the response.
    const a = Buffer.from(sent, "utf8");
    const b = Buffer.from(expected, "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
