import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, MaxLength } from 'class-validator';
import { TRECHOS } from '../medley';

export class MedleyParteDto {
  @ApiProperty({ example: 12 })
  @IsInt()
  musicaId: number;

  @ApiPropertyOptional({ description: 'Versão da música usada nesta parte' })
  @IsOptional()
  @IsInt()
  versaoId?: number;

  @ApiPropertyOptional({ example: 'D' })
  @IsOptional()
  @IsString()
  @MaxLength(8)
  tom?: string;

  @ApiPropertyOptional({ enum: TRECHOS, example: 'Só refrão' })
  @IsOptional()
  @IsIn(TRECHOS)
  trecho?: string;
}
