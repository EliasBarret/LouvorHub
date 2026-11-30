import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsString,
  MinLength,
  MaxLength,
  IsOptional,
  Matches,
} from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'João Silva' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nome: string;

  @ApiProperty({ example: 'joao@email.com' })
  @IsEmail({}, { message: 'E-mail inválido.' })
  email: string;

  @ApiProperty({ example: 'senha123' })
  @IsString()
  @MinLength(6, { message: 'Senha deve ter no mínimo 6 caracteres.' })
  senha: string;

  @ApiPropertyOptional({ example: 'Violonista' })
  @IsOptional()
  @IsString()
  funcao?: string;

  @ApiPropertyOptional({ example: 'Ministério de Louvor Palavra Viva' })
  @IsOptional()
  @IsString()
  ministerio?: string;

  @ApiPropertyOptional({ description: 'Foto de perfil opcional em data URL JPEG' })
  @IsOptional()
  @IsString()
  @MaxLength(80_000)
  @Matches(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/)
  avatar?: string | null;
}
