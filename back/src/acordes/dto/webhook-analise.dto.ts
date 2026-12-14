import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export const MOTIVOS_FALHA = [
  'download_bloqueado',
  'video_indisponivel',
  'duracao_excedida',
  'formato_invalido',
  'erro_analise',
] as const;

// "N" (sem acorde) ou raiz + qualidade + baixo opcional: G, F#m7, Bbmaj7, Cm7b5, D/F#, Eb/G.
export const ACORDE_VALIDO =
  /^(N|[A-G][#b]?[a-z0-9#b+()]{0,10}(\/[A-G][#b]?)?)$/;

// 12 min a 300 BPM; acima disso o worker já recusa a música.
const MAX_BATIDAS = 3600;
const MAX_TRECHOS = 2000;

export class TrechoAcordeDto {
  @ApiProperty({ example: 3.2 })
  @IsNumber()
  @Min(0)
  inicio: number;

  @ApiProperty({ example: 6.4 })
  @IsNumber()
  @Min(0)
  fim: number;

  @ApiProperty({ example: 'E/G#' })
  @IsString()
  @Matches(ACORDE_VALIDO)
  acorde: string;
}

/** Resultado enviado pelo audio-worker ao terminar (ou falhar) uma análise. */
export class WebhookAnaliseDto {
  @ApiProperty({ example: 42 })
  @IsInt()
  @IsPositive()
  analiseId: number;

  @ApiProperty({ enum: ['concluida', 'falhou'] })
  @IsIn(['concluida', 'falhou'])
  status: 'concluida' | 'falhou';

  @ApiPropertyOptional({ example: 'Nome do louvor' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  titulo?: string;

  @ApiPropertyOptional({ example: 312 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(24 * 60 * 60)
  duracaoSeg?: number;

  @ApiPropertyOptional({ example: 'A' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-G][#b]?m?$/)
  tomDetectado?: string;

  @ApiPropertyOptional({ example: 74.5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(400)
  bpm?: number;

  @ApiPropertyOptional({ example: 'chordino-1.0' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  versaoAnalisador?: string;

  @ApiPropertyOptional({ type: [TrechoAcordeDto] })
  @ValidateIf(
    (o: WebhookAnaliseDto) =>
      o.status === 'concluida' || o.acordes !== undefined,
  )
  @IsArray()
  @ArrayMaxSize(MAX_TRECHOS)
  @ValidateNested({ each: true })
  @Type(() => TrechoAcordeDto)
  acordes?: TrechoAcordeDto[];

  @ApiPropertyOptional({ type: [Number], example: [0.42, 1.3, 2.18] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_BATIDAS)
  @IsNumber({}, { each: true })
  batidas?: number[];

  @ApiPropertyOptional({ enum: MOTIVOS_FALHA })
  @IsOptional()
  @IsIn(MOTIVOS_FALHA)
  motivoFalha?: (typeof MOTIVOS_FALHA)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  mensagemErro?: string;
}
