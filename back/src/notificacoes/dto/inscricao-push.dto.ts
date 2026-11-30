import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDefined,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class ChavesInscricaoPushDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  p256dh: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  auth: string;
}

/** Formato de `PushSubscription.toJSON()` enviado pelo navegador. */
export class InscricaoPushDto {
  @ApiProperty({ example: 'https://fcm.googleapis.com/fcm/send/...' })
  @IsString()
  @MaxLength(2048)
  endpoint: string;

  @ApiPropertyOptional({ nullable: true, type: Number })
  @IsOptional()
  @IsNumber()
  expirationTime?: number | null;

  @ApiProperty({ type: ChavesInscricaoPushDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => ChavesInscricaoPushDto)
  keys: ChavesInscricaoPushDto;
}

export class CancelarInscricaoPushDto {
  @ApiProperty()
  @IsString()
  @MaxLength(2048)
  endpoint: string;
}
