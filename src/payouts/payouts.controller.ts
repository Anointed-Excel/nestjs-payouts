import {
  Body, Controller, Get, Headers, HttpCode, NotFoundException, Param, Post, UseGuards,
} from "@nestjs/common";
import { ApiKeyGuard } from "./api-key.guard";
import { CreatePayoutDto } from "./create-payout.dto";
import { PayoutsService } from "./payouts.service";

@Controller("payouts")
@UseGuards(ApiKeyGuard)
export class PayoutsController {
  // The service arrives through the constructor. Nest resolves it by type.
  constructor(private readonly payouts: PayoutsService) {}

  @Post()
  @HttpCode(200) // 200 rather than 201, because a replay is not a creation
  async create(
    @Body() dto: CreatePayoutDto,
    @Headers("idempotency-key") idempotencyKey?: string,
  ) {
    const { payout, replayed } = await this.payouts.create(dto, idempotencyKey);
    return {
      id: payout.id,
      merchantId: payout.merchantId,
      amountMinor: payout.amountMinor,
      currency: payout.currency,
      status: payout.status,
      providerReference: payout.providerReference,
      replayed, // the caller can see their retry was absorbed, not re-paid
    };
  }

  // Demonstration only. Same request, same validation, no database lock.
  @Post("unsafe")
  @HttpCode(200)
  async createUnsafe(
    @Body() dto: CreatePayoutDto,
    @Headers("idempotency-key") idempotencyKey?: string,
  ) {
    const { payout, replayed } = await this.payouts.createNaive(dto, idempotencyKey);
    return { id: payout.id, status: payout.status, replayed };
  }

  @Get(":id")
  async findOne(@Param("id") id: string) {
    const payout = await this.payouts.findOne(id);
    if (!payout) throw new NotFoundException(`no payout ${id}`); // becomes a clean 404
    return payout;
  }

  @Get("merchant/:merchantId")
  findByMerchant(@Param("merchantId") merchantId: string) {
    return this.payouts.findByMerchant(merchantId);
  }
}
