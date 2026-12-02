import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsString,
  IsOptional,
  IsInt,
  IsArray,
  IsEnum,
  Min,
  Max,
  IsUrl,
  MaxLength,
  ArrayMaxSize,
  ArrayMinSize,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { FormatoMusica, OrigemMusica, TipoMusica } from '@prisma/client';
import { VersaoMusicaDto } from './versao-musica.dto';
import { MedleyParteDto } from './medley-parte.dto';
import { MIN_PARTES_MEDLEY } from '../medley';

export class CreateMusicaDto {
  @ApiProperty({ example: 'Deus de Promessas' })
  @IsString()
  @MaxLength(200)
  titulo: string;

  @ApiPropertyOptional({ example: 'Toque no Altar' })
  @IsOptional()
  @IsString()
  artista?: string;

  @ApiPropertyOptional({ example: 'G', description: 'Tom masculino' })
  @IsOptional()
  @IsString()
  tom?: string;

  @ApiPropertyOptional({ example: 'E', description: 'Tom feminino' })
  @IsOptional()
  @IsString()
  tomFeminino?: string;

  @ApiPropertyOptional({ example: 72 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(300)
  bpm?: number;

  @ApiPropertyOptional({ type: [Number], description: 'IDs das tags' })
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  tagIds?: number[];

  @ApiPropertyOptional({
    enum: TipoMusica,
    isArray: true,
    description: 'Tipos da música',
  })
  @IsOptional()
  @IsArray()
  @IsEnum(TipoMusica, { each: true })
  tipos?: TipoMusica[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  linkYoutube?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  linkSpotify?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  observacoes?: string;

  @ApiPropertyOptional({ enum: FormatoMusica, description: 'Definido na criação; não muda depois' })
  @IsOptional()
  @IsEnum(FormatoMusica)
  formato?: FormatoMusica;

  @ApiPropertyOptional({ enum: OrigemMusica })
  @IsOptional()
  @IsEnum(OrigemMusica)
  origem?: OrigemMusica;

  @ApiPropertyOptional({ description: 'ID da faixa no provedor (ex.: Deezer); evita duplicar' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  externoId?: string;

  @ApiPropertyOptional({ description: 'URL https da capa (ou null para remover)' })
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  capaUrl?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  isrc?: string;

  @ApiPropertyOptional({ example: 245 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(7200)
  duracaoSeg?: number;

  @ApiPropertyOptional({
    type: [VersaoMusicaDto],
    description: 'Versões da música; sem este campo, os campos acima viram a versão "Original"',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => VersaoMusicaDto)
  versoes?: VersaoMusicaDto[];

  @ApiPropertyOptional({
    type: [MedleyParteDto],
    description: `Partes do medley, na ordem (mínimo ${MIN_PARTES_MEDLEY}, sem máximo; pode repetir música)`,
  })
  @ValidateIf((dto: CreateMusicaDto) => dto.formato === FormatoMusica.medley || dto.partes !== undefined)
  @IsArray()
  @ArrayMinSize(MIN_PARTES_MEDLEY)
  @ValidateNested({ each: true })
  @Type(() => MedleyParteDto)
  partes?: MedleyParteDto[];
}

export class UpdateMusicaDto extends CreateMusicaDto {}
