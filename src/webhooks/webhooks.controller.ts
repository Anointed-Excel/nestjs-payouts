import { Body, Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { ProviderWebhookDto } from "./provider-webhook.dto";
import { SignatureGuard } from "./signature.guard";
import { WebhooksService } from "./webhooks.service";

@Controller("webhooks")
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  // Guard runs BEFORE the validation pipe, so an unsigned request is rejected
  // before we have even looked at the body.
  @Post("provider")
  @UseGuards(SignatureGuard)
  @HttpCode(200) // always 200 once it is genuinely ours. see the service for why.
  handle(@Body() dto: ProviderWebhookDto, @Req() req: Request) {
    return this.webhooks.handle(dto, req.body as Record<string, unknown>);
  }
}
