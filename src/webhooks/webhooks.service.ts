import { Injectable, Logger } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { ProviderWebhookDto } from "./provider-webhook.dto";
import { WebhookEvent } from "./webhook-event.schema";
import { Payout } from "../payouts/payout.schema";

export interface WebhookResult {
  received: true;
  duplicate: boolean;
  outcome: "applied" | "ignored" | "already-processed";
}

@Injectable()
export class WebhooksService {
  private readonly log = new Logger(WebhooksService.name);

  constructor(
    @InjectModel(WebhookEvent.name) private readonly events: Model<WebhookEvent>,
    @InjectModel(Payout.name) private readonly payouts: Model<Payout>,
  ) {}

  async handle(dto: ProviderWebhookDto, raw: Record<string, unknown>): Promise<WebhookResult> {
    // STEP 1. Claim the event BEFORE doing anything with it.
    //
    // Same shape as the payout path: insert first, let the unique index decide.
    // Two concurrent deliveries of the same event both reach this line; only one
    // insert survives.
    try {
      await this.events.create({
        eventId: dto.eventId,
        type: dto.type,
        reference: dto.reference,
        payload: raw,
        outcome: "received",
      });
    } catch (err: any) {
      if (err?.code === 11000) {
        // Already processed. Do NOT touch the payout again.
        //
        // And return success, not an error. If I answer 4xx or 5xx the provider will
        // retry, and retry harder, and a retry storm is worse than the duplicate was.
        // A duplicate I handled correctly is not a failure on their side.
        this.log.warn(`duplicate webhook ${dto.eventId}, ignoring`);
        return { received: true, duplicate: true, outcome: "already-processed" };
      }
      throw err;
    }

    // STEP 2. Only now apply it. First delivery only, guaranteed by the index above.
    const payout = await this.payouts.findOne({ providerReference: dto.reference }).exec();

    if (!payout) {
      // An event for a payout we have no record of. Never guess: record and move on,
      // so somebody can look at it. Creating a payout here would let anyone who can
      // reach this endpoint invent one.
      this.log.error(`webhook ${dto.eventId} references unknown payout ${dto.reference}`);
      await this.events.updateOne({ eventId: dto.eventId }, { outcome: "ignored" }).exec();
      return { received: true, duplicate: false, outcome: "ignored" };
    }

    payout.status = dto.type === "transfer.success" ? "paid" : "failed";
    if (dto.type === "transfer.failed") payout.failureReason = "provider reported failure";
    await payout.save();

    await this.events.updateOne({ eventId: dto.eventId }, { outcome: "applied" }).exec();
    return { received: true, duplicate: false, outcome: "applied" };
  }
}
