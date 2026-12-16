import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";

export type PayoutDocument = HydratedDocument<Payout>;

@Schema({ timestamps: true, collection: "payouts" })
export class Payout {
  // THE LOCK. A unique index here is what makes the endpoint idempotent.
  // Not an if-check in application code: two concurrent requests both pass an
  // if-check. Only the database can refuse the second insert.
  @Prop({ required: true, unique: true, index: true })
  idempotencyKey: string;

  @Prop({ required: true, index: true })
  merchantId: string;

  // Money is stored in the smallest unit as an integer. Never a float.
  @Prop({ required: true, min: 1 })
  amountMinor: number;

  @Prop({ required: true, uppercase: true, minlength: 3, maxlength: 3 })
  currency: string;

  @Prop({ required: true, enum: ["pending", "paid", "failed"], default: "pending" })
  status: "pending" | "paid" | "failed";

  // The reference sent to the payment provider. Derived from the idempotency key,
  // never random, so a retry reaches the provider as THE SAME transfer.
  @Prop({ required: true })
  providerReference: string;

  @Prop()
  failureReason?: string;
}

export const PayoutSchema = SchemaFactory.createForClass(Payout);
