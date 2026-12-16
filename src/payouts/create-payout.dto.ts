import { IsInt, IsNotEmpty, IsString, Length, Min } from "class-validator";

export class CreatePayoutDto {
  @IsString()
  @IsNotEmpty()
  merchantId: string;

  @IsInt({ message: "amountMinor must be an integer in the smallest currency unit" })
  @Min(1)
  amountMinor: number;

  @IsString()
  @Length(3, 3, { message: "currency must be a 3 letter code, for example USD" })
  currency: string;
}
