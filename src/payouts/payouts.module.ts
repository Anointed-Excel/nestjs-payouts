import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { PayoutsController } from "./payouts.controller";
import { PayoutsService } from "./payouts.service";
import { Payout, PayoutSchema } from "./payout.schema";

// The box. Nest reads this to know what exists and what to inject where.
// Forget to list a provider here and you get:
//   "Nest can't resolve dependencies of PayoutsController"
@Module({
  imports: [MongooseModule.forFeature([{ name: Payout.name, schema: PayoutSchema }])],
  controllers: [PayoutsController],
  providers: [PayoutsService],
})
export class PayoutsModule {}
