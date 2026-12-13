import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsString,
  IsOptional,
  IsDateString,
  IsArray,
  IsBoolean,
  IsInt,
  IsEnum,
  IsObject,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { StatusRepertorio } from '@prisma/client';

export class PaletaCoresItemDto {
  @ApiProperty({ example: 'Camisa', description: 'Peça de roupa ou grupo a que as cores se aplicam' })
  @IsString()
  @MaxLength(60)
  descricao: string;

  @ApiProperty({ type: [String], example: ['#FFFFFF', '#1F3A5F'], description: 'Cores no formato #RRGGBB' })
  @IsArray()
  @ArrayMaxSize(8)
  @Matches(/^#[0-9A-Fa-f]{6}$/, { each: true, message: 'Cada cor deve estar no formato #RRGGBB.' })
  cores: string[];

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: { type: 'string' },
    example: { '#F5F0DC': 'bege' },
    description: 'Nomes dados a cores personalizadas (#RRGGBB → nome)',
  })
  @IsOptional()
  @IsObject()
  nomes?: Record<string, string>;
}

export class MusicoEscaladoDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  usuarioId: number;

  @ApiProperty({ example: 'Guitarra' })
  @IsString()
  instrumento: string;
}

export class MusicaRepertorioDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  musicaId: number;

  @ApiPropertyOptional({ example: 'G', description: 'Tom usado neste culto (sobrescreve o tom padrão da música)' })
  @IsOptional()
  @IsString()
  tomOverride?: string;

  @ApiPropertyOptional({ example: 3, description: 'Versão da música (ex.: Acústico); sem ela vale a versão principal' })
  @IsOptional()
  @IsInt()
  versaoId?: number;

  @ApiPropertyOptional({ type: [Number], description: 'IDs dos cantores escalados para esta música' })
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  cantores?: number[];

  @ApiPropertyOptional({ type: [MusicoEscaladoDto], description: 'Músicos escalados para esta música com seus instrumentos' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MusicoEscaladoDto)
  musicos?: MusicoEscaladoDto[];

  @ApiPropertyOptional({
    example: 4,
    nullable: true,
    description:
      'Quem conduz a música neste culto (precisa estar entre os escalados nela). Enviar null tira a condução; omitir mantém a atual.',
  })
  @IsOptional()
  @IsInt()
  conducaoId?: number | null;
}

export class DefinirConducaoDto {
  @ApiProperty({ example: 4, nullable: true, description: 'Quem conduz a música; null tira a condução.' })
  @IsOptional()
  @IsInt()
  usuarioId: number | null;
}

export class BlocoRepertorioDto {
  @ApiProperty({ example: 'Adorações', description: 'Nome do bloco (Abertura, Adorações, Ofertório, Solo, Apelo…)' })
  @IsString()
  nome: string;

  @ApiPropertyOptional({ example: 'Larissa', description: 'Descrição adicional, ex: nome do solista ou grupo' })
  @IsOptional()
  @IsString()
  descricao?: string;

  @ApiProperty({ type: [MusicaRepertorioDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MusicaRepertorioDto)
  musicas: MusicaRepertorioDto[];
}

export class CreateRepertorioDto {
  @ApiProperty({ example: 'Culto de Domingo — Manhã' })
  @IsString()
  nome: string;

  @ApiProperty({ example: '2026-04-20' })
  @IsDateString()
  dataCulto: string;

  @ApiPropertyOptional({ example: '10:00' })
  @IsOptional()
  @IsString()
  horario?: string;

  @ApiPropertyOptional({ example: '12:00', description: 'Horário de término do culto (HH:MM)' })
  @IsOptional()
  @IsString()
  horarioFim?: string;

  @ApiProperty({ example: 'Culto de Domingo — Manhã' })
  @IsString()
  tipoCulto: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  localCulto?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  aviso?: string;

  @ApiPropertyOptional({
    type: [PaletaCoresItemDto],
    description: 'Paleta de cores (vestimentas) combinada para o culto. Enviar [] remove a paleta; omitir mantém a atual.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => PaletaCoresItemDto)
  paletaCores?: PaletaCoresItemDto[];

  @ApiPropertyOptional({
    default: true,
    description: 'Pede que os escalados confirmem se poderão participar. Omitir mantém o valor atual (true ao criar).',
  })
  @IsOptional()
  @IsBoolean()
  pedirConfirmacao?: boolean;

  @ApiPropertyOptional({ enum: StatusRepertorio })
  @IsOptional()
  @IsEnum(StatusRepertorio)
  status?: StatusRepertorio;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  igrejaId?: number;

  @ApiPropertyOptional({ type: [BlocoRepertorioDto], description: 'Blocos do repertório organizados por seção (Abertura, Adorações, etc.)' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BlocoRepertorioDto)
  blocos?: BlocoRepertorioDto[];

  @ApiPropertyOptional({ type: [MusicaRepertorioDto], description: 'Lista plana de músicas (legado — use blocos quando possível)' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MusicaRepertorioDto)
  musicas?: MusicaRepertorioDto[];
}

export class UpdateRepertorioDto extends CreateRepertorioDto {}

