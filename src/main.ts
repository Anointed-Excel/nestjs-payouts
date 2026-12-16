import "reflect-metadata";               // MUST be first. Decorators do not work without it.
import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import { AppModule } from "./app.module";

async function bootstrap() {
  // rawBody: true keeps the exact bytes the provider sent, which the webhook
  // signature must be computed over. Re-serialising the parsed object can
  // reorder keys and silently break verification.
  const app = await NestFactory.create(AppModule, { rawBody: true });

  // Validation for every endpoint, declared once.
  // whitelist strips any field not declared on the DTO, which matters on a money
  // endpoint: a caller cannot smuggle in an extra field.
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );

  const port = process.env.PORT ?? 3000;
  await app.listen(port, "0.0.0.0");
  console.log(`payouts service listening on ${port}`);
}
bootstrap();
