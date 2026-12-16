import { IsIn, IsNotEmpty, IsString } from "class-validator";

export class ProviderWebhookDto {
  @IsString()
  @IsNotEmpty()
  eventId: string;

  @IsIn(["transfer.success", "transfer.failed"])
  type: "transfer.success" | "transfer.failed";

  // The reference WE generated and sent them. This is how the event finds its payout.
  @IsString()
  @IsNotEmpty()
  reference: string;
}
