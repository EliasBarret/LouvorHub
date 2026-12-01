import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  MinLength,
} from 'class-validator';

export class CreateTipoCultoDto {
  @ApiProperty({ example: 'Culto de Domingo — Manhã' })
  @IsString()
  @MinLength(2)
  nome: string;

  @ApiProperty({ example: '09:00', description: 'Horário de início do culto (HH:MM)' })
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'Horário deve estar no formato HH:MM' })
  horario: string;

  @ApiPropertyOptional({ example: '11:00', description: 'Horário de término do culto (HH:MM)' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'Horário de fim deve estar no formato HH:MM' })
  horarioFim?: string;

  @ApiPropertyOptional({
    type: [Number],
    example: [0],
    description: 'Dias da semana em que o culto acontece (0 = domingo … 6 = sábado). Sugere a data na nova escala.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  diasSemana?: number[];

  @ApiPropertyOptional({ example: 1, description: 'ID da igreja (opcional)' })
  @IsOptional()
  @IsInt()
  igrejaId?: number;
}

export class UpdateTipoCultoDto extends CreateTipoCultoDto {}
