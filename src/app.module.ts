import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { MongooseModule } from "@nestjs/mongoose";
import { PayoutsModule } from "./payouts/payouts.module";
import { WebhooksModule } from "./webhooks/webhooks.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRoot(process.env.MONGO_URL ?? "mongodb://127.0.0.1:27017/payouts"),
    PayoutsModule,
    WebhooksModule,
  ],
})
export class AppModule {}
