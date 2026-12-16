import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { Request } from "express";

// A guard answers one question: may this request proceed?
// Return false and Nest sends 403. Guards run BEFORE pipes, so authorisation
// is decided before the body is even validated.
@Injectable()
export class ApiKeyGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Request>();
    const expected = process.env.API_KEY;
    if (!expected) return true;              // fail open when unset, for local dev
    return req.headers["x-api-key"] === expected;
  }
}
