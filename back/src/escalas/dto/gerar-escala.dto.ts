import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

const DATA = /^\d{4}-\d{2}-\d{2}$/;

export class ConfigGeracaoDto {
  @ApiPropertyOptional({
    enum: ['equilibrada', 'rodizio', 'manter_base'],
    description:
      'Equilibrada: quem tocou menos no período · Rodízio: há mais tempo sem tocar · Manter base: última equipe do culto',
  })
  @IsOptional()
  @IsIn(['equilibrada', 'rodizio', 'manter_base'])
  estrategiaEquipe?: 'equilibrada' | 'rodizio' | 'manter_base';

  @ApiPropertyOptional({ enum: ['rodizio', 'mais_tocadas', 'equilibrio'] })
  @IsOptional()
  @IsIn(['rodizio', 'mais_tocadas', 'equilibrio'])
  estrategiaMusicas?: 'rodizio' | 'mais_tocadas' | 'equilibrio';

  @ApiPropertyOptional({
    example: { Vocal: 2, Violão: 1, Teclado: 1 },
    description:
      'Pessoas por função. Omitir usa a composição da última escala do culto.',
  })
  @IsOptional()
  @IsObject()
  vagas?: Record<string, number>;

  @ApiPropertyOptional({
    example: { Abertura: 1, Adorações: 3, Apelo: 1 },
    description:
      'Músicas por momento. Omitir usa a estrutura da última escala do culto.',
  })
  @IsOptional()
  @IsObject()
  momentos?: Record<string, number>;

  @ApiPropertyOptional({
    example: 3,
    description:
      'Não repetir músicas tocadas (ou já agendadas) nas últimas N semanas',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(12)
  evitarSemanas?: number;

  @ApiPropertyOptional({
    enum: [1, 3, 6, 12],
    description: 'Período de análise do histórico, em meses',
  })
  @IsOptional()
  @IsIn([1, 3, 6, 12])
  periodoMeses?: number;
}

export class PenalizarSugestaoDto {
  @ApiProperty({ type: [Number] })
  @IsArray()
  @ArrayMaxSize(50)
  @IsInt({ each: true })
  musicaIds: number[];

  @ApiProperty({ type: [Number] })
  @IsArray()
  @ArrayMaxSize(50)
  @IsInt({ each: true })
  usuarioIds: number[];
}

export class GerarEscalaDto extends ConfigGeracaoDto {
  @ApiProperty()
  @IsInt()
  igrejaId: number;

  @ApiPropertyOptional({
    description:
      'Culto: define a estrutura e a equipe base (última escala do mesmo culto)',
  })
  @IsOptional()
  @IsInt()
  tipoCultoId?: number;

  @ApiProperty({ example: '2026-12-06' })
  @Matches(DATA, { message: 'Use o formato AAAA-MM-DD.' })
  data: string;

  @ApiPropertyOptional({
    type: PenalizarSugestaoDto,
    description: '"Gerar outra sugestão": evita repetir a anterior',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => PenalizarSugestaoDto)
  penalizar?: PenalizarSugestaoDto;

  @ApiPropertyOptional({
    description: 'Escala em edição, ignorada no histórico',
  })
  @IsOptional()
  @IsInt()
  excluirRepertorioId?: number;
}

export class GerarMesDto extends ConfigGeracaoDto {
  @ApiProperty()
  @IsInt()
  igrejaId: number;

  @ApiProperty()
  @IsInt()
  tipoCultoId: number;

  @ApiProperty({ example: '2026-12' })
  @Matches(/^\d{4}-\d{2}$/, { message: 'Use o formato AAAA-MM.' })
  mes: string;
}

export class SalvarPreferenciaDto extends ConfigGeracaoDto {
  @ApiProperty()
  @IsInt()
  igrejaId: number;

  @ApiProperty()
  @IsInt()
  tipoCultoId: number;
}
