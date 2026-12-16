import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { MongooseModule } from "@nestjs/mongoose";
import { PayoutsModule } from "./payouts/payouts.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRoot(process.env.MONGO_URL ?? "mongodb://127.0.0.1:27017/payouts"),
    PayoutsModule,
  ],
})
export class AppModule {}
