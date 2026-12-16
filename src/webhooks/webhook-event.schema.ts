import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";

export type WebhookEventDocument = HydratedDocument<WebhookEvent>;

@Schema({ timestamps: true, collection: "webhook_events" })
export class WebhookEvent {
  // THE LOCK, and note what is different from the payout case.
  //
  // Outbound (I initiate the work): I DERIVE the key, because I cannot trust the
  //   caller to send a stable one. A random key per attempt means a retry pays twice.
  //
  // Inbound (someone calls me): I use THEIR id. The provider already sends a stable
  //   event id that is identical across their own retries. Theirs is better than
  //   anything I could compute, because it is the provider's own notion of "same event".
  @Prop({ required: true, unique: true, index: true })
  eventId: string;

  @Prop({ required: true, index: true })
  type: string;

  // The payout this event refers to, by the reference WE sent them.
  @Prop({ required: true, index: true })
  reference: string;

  // The raw event, stored before we act on it. If our handling logic is wrong we can
  // replay from this rather than asking the provider to resend.
  @Prop({ type: Object, required: true })
  payload: Record<string, unknown>;

  @Prop({ required: true, enum: ["received", "applied", "ignored"], default: "received" })
  outcome: "received" | "applied" | "ignored";
}

export const WebhookEventSchema = SchemaFactory.createForClass(WebhookEvent);
