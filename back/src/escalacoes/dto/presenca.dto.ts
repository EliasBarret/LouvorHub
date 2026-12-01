import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, MaxLength } from 'class-validator';

export class PresencaDto {
  @ApiProperty({ enum: ['confirmado', 'recusado'] })
  @IsIn(['confirmado', 'recusado'])
  status: 'confirmado' | 'recusado';

  @ApiPropertyOptional({
    example: 'Viagem de trabalho',
    description: 'Motivo, só considerado ao recusar',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  motivo?: string;
}

export class SubstituirDto {
  @ApiProperty({
    description: 'Quem sai da escala (assume as músicas na pessoa que entra)',
  })
  @IsInt()
  deUsuarioId: number;

  @ApiProperty({
    description: 'Quem entra no lugar, com os mesmos instrumentos',
  })
  @IsInt()
  paraUsuarioId: number;
}
