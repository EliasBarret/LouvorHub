import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

const DATA = /^\d{4}-\d{2}-\d{2}$/;

export class CreateIndisponibilidadeDto {
  @ApiProperty({
    example: '2026-12-24',
    description: 'Primeiro dia em que não poderá ser escalado (AAAA-MM-DD)',
  })
  @IsString()
  @Matches(DATA, { message: 'Use o formato AAAA-MM-DD.' })
  dataInicio: string;

  @ApiProperty({
    example: '2026-12-27',
    description: 'Último dia da indisponibilidade (AAAA-MM-DD)',
  })
  @IsString()
  @Matches(DATA, { message: 'Use o formato AAAA-MM-DD.' })
  dataFim: string;

  @ApiPropertyOptional({
    example: 'Viagem de Natal',
    description: 'Só quem monta as escalas enxerga o motivo',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  motivo?: string;
}

export class UpdateIndisponibilidadeDto extends CreateIndisponibilidadeDto {}
