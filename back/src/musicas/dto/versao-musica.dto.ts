import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { TipoMusica } from '@prisma/client';

export class ReferenciaDto {
  @ApiPropertyOptional({ example: 'Ao vivo no culto' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  descricao?: string;

  @ApiProperty({ example: 'https://www.youtube.com/watch?v=xyz' })
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  url: string;
}

export class VersaoMusicaDto {
  @ApiPropertyOptional({
    description: 'Versão existente (omitir para criar uma nova)',
  })
  @IsOptional()
  @IsInt()
  id?: number;

  @ApiProperty({ example: 'Acústico' })
  @IsString()
  @MaxLength(60)
  nome: string;

  @ApiPropertyOptional({ description: 'Exatamente uma versão é a principal' })
  @IsOptional()
  @IsBoolean()
  principal?: boolean;

  @ApiPropertyOptional({ example: 'G' })
  @IsOptional()
  @IsString()
  @MaxLength(8)
  tom?: string;

  @ApiPropertyOptional({ example: 'E' })
  @IsOptional()
  @IsString()
  @MaxLength(8)
  tomFeminino?: string;

  @ApiPropertyOptional({ example: 72 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(300)
  bpm?: number;

  @ApiPropertyOptional({ example: 245 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(7200)
  duracaoSeg?: number;

  @ApiPropertyOptional({ enum: TipoMusica, isArray: true })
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
  linkCifra?: string;

  @ApiPropertyOptional({ type: [ReferenciaDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ReferenciaDto)
  referencias?: ReferenciaDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  observacoes?: string;
}
