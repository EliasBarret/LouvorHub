import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PerfilMembro } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

export class IgrejaUsuarioAdminDto {
  @ApiProperty()
  @IsInt()
  igrejaId: number;

  @ApiProperty({ enum: PerfilMembro })
  @IsEnum(PerfilMembro)
  perfil: PerfilMembro;
}

export class UpdateUsuarioAdminDto {
  @ApiPropertyOptional({ enum: PerfilMembro })
  @IsOptional()
  @IsEnum(PerfilMembro)
  perfil?: PerfilMembro;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  funcao?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ministerio?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  instrumentos?: string[];

  @ApiPropertyOptional({ type: [IgrejaUsuarioAdminDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => IgrejaUsuarioAdminDto)
  igrejas?: IgrejaUsuarioAdminDto[];
}
