import { Injectable, Logger } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { createHash } from "crypto";
import { CreatePayoutDto } from "./create-payout.dto";
import { Payout, PayoutDocument } from "./payout.schema";

export interface PayoutResult {
  payout: PayoutDocument;
  replayed: boolean; // true when this request was a retry of one already accepted
}

@Injectable()
export class PayoutsService {
  private readonly log = new Logger(PayoutsService.name);

  // Nest hands us the model. We never call new PayoutsService() or connect by hand.
  constructor(
    @InjectModel(Payout.name) private readonly payoutModel: Model<Payout>,
  ) {}

  /**
   * Derive a stable key from the request itself.
   *
   * This is the part most people get wrong. If the CLIENT generates a fresh
   * random key on every attempt, a retry looks like a brand new payout and the
   * merchant is paid twice. The key must be a function of WHAT is being paid,
   * so the same intent always produces the same key.
   *
   * A client-supplied Idempotency-Key header is honoured when present, because
   * the caller may legitimately want two identical payouts to be distinct.
   */
  deriveKey(dto: CreatePayoutDto, clientKey?: string): string {
    if (clientKey && clientKey.trim()) return clientKey.trim();
    const material = `${dto.merchantId}:${dto.amountMinor}:${dto.currency.toUpperCase()}`;
    return createHash("sha256").update(material).digest("hex");
  }

  async create(dto: CreatePayoutDto, clientKey?: string): Promise<PayoutResult> {
    const idempotencyKey = this.deriveKey(dto, clientKey);

    // The provider reference is DERIVED, never random. A retry must arrive at the
    // payment provider as the same transfer, not a new one.
    const providerReference = `PO_${idempotencyKey.slice(0, 24)}`;

    // STEP 1. Write the row BEFORE any money moves.
    // The unique index on idempotencyKey is the lock. If two requests race, the
    // database refuses the second one. An if-check in application code cannot do
    // this, because both requests pass the check before either writes.
    let payout: PayoutDocument;
    try {
      payout = await this.payoutModel.create({
        idempotencyKey,
        merchantId: dto.merchantId,
        amountMinor: dto.amountMinor,
        currency: dto.currency.toUpperCase(),
        status: "pending",
        providerReference,
      });
    } catch (err: any) {
      // 11000 is Mongo's duplicate key error. It means this exact payout was
      // already accepted, so this request is a retry. Return what exists.
      // We do NOT pay again, and we do NOT raise an error: a retry that is
      // correctly absorbed should look successful to the caller.
      if (err?.code === 11000) {
        const existing = await this.payoutModel.findOne({ idempotencyKey }).exec();
        if (existing) {
          this.log.warn(`replayed payout ${idempotencyKey.slice(0, 12)} for ${dto.merchantId}`);
          return { payout: existing, replayed: true };
        }
      }
      throw err;
    }

    // STEP 2. Only now does the money move.
    // If this process dies here, the row survives as "pending" and a retry is
    // absorbed by the unique index rather than paying twice. That is the whole
    // point of writing the row first.
    try {
      await this.callProvider(providerReference, dto);
      payout.status = "paid";
      await payout.save();
    } catch (err: any) {
      payout.status = "failed";
      payout.failureReason = err?.message ?? "provider call failed";
      await payout.save();
    }

    return { payout, replayed: false };
  }

  /** Stands in for the real payment provider. */
  private async callProvider(reference: string, dto: CreatePayoutDto): Promise<void> {
    this.log.log(`disbursing ${dto.amountMinor} ${dto.currency} ref=${reference}`);
    await new Promise((r) => setTimeout(r, 50));
  }

  /**
   * DELIBERATELY BROKEN. This is the "obvious" fix, and it is the one most people
   * reach for: look first, then create. Keep it, because being able to SHOW why it
   * fails is worth more than asserting that it does.
   *
   * Under a race, every request runs findOne BEFORE any of them has inserted.
   * They all see nothing. They all create. An if-check is not a lock, because
   * between the check and the write there is a gap, and the gap is where the
   * second request lives.
   */
  async createNaive(dto: CreatePayoutDto, clientKey?: string): Promise<PayoutResult> {
    const idempotencyKey = this.deriveKey(dto, clientKey);

    const existing = await this.payoutModel.findOne({ idempotencyKey }).exec();
    if (existing) return { payout: existing, replayed: true };   // the gap is HERE

    const payout = await this.payoutModel.create({
      idempotencyKey,
      merchantId: dto.merchantId,
      amountMinor: dto.amountMinor,
      currency: dto.currency.toUpperCase(),
      status: "paid",
      providerReference: `PO_${idempotencyKey.slice(0, 24)}`,
    });
    return { payout, replayed: false };
  }

  findOne(id: string) {
    return this.payoutModel.findById(id).exec();
  }

  findByMerchant(merchantId: string) {
    return this.payoutModel.find({ merchantId }).sort({ createdAt: -1 }).limit(50).exec();
  }
}
