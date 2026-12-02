import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsString, Matches, MaxLength } from 'class-validator';
import { StatusArtistaCatalogo } from '@prisma/client';

export class StatusArtistaDto {
  @ApiProperty({
    enum: StatusArtistaCatalogo,
    example: StatusArtistaCatalogo.bloqueado,
  })
  @IsEnum(StatusArtistaCatalogo)
  status: StatusArtistaCatalogo;
}

export class BloquearArtistaDto {
  @ApiProperty({ example: '1234', description: 'ID do artista no Deezer' })
  @IsString()
  @Matches(/^\d{1,20}$/)
  externoId: string;

  @ApiProperty({ example: 'Nome do artista' })
  @IsString()
  @MaxLength(200)
  nome: string;
}
