import {
  Controller,
  Get,
  Put,
  Delete,
  Body,
  Param,
  ParseBoolPipe,
  ParseIntPipe,
  Query,
  ParseIntPipe as ParseInt,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { UsuariosService } from './usuarios.service';
import { UpdatePerfilDto } from './dto/update-perfil.dto';
import { UpdateUsuarioAdminDto } from './dto/update-usuario-admin.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AdminGuard } from '../common/guards/admin.guard';

@ApiTags('Usuarios')
@ApiBearerAuth()
@Controller('api/usuarios')
export class UsuariosController {
  constructor(private usuariosService: UsuariosService) {}

  @Get('me')
  @ApiOperation({ summary: 'Retorna dados do usuário autenticado' })
  getMe(@CurrentUser() user: any) {
    return this.usuariosService.getMe(user.id);
  }

  @Get('me/stats')
  @ApiOperation({ summary: 'Estatísticas de perfil do usuário autenticado' })
  getPerfilStats(@CurrentUser() user: any) {
    return this.usuariosService.getPerfilStats(user.id);
  }

  @Put('me')
  @ApiOperation({ summary: 'Atualiza perfil do usuário autenticado' })
  updateMe(@CurrentUser() user: any, @Body() dto: UpdatePerfilDto) {
    return this.usuariosService.updateMe(user.id, dto);
  }

  @Get()
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: 'Lista todos os membros' })
  @ApiQuery({
    name: 'comAusencias',
    required: false,
    type: Boolean,
    description:
      'Lista somente usuários com pelo menos uma ausência registrada, inclusive passada.',
  })
  getMembros(
    @Query('pagina', new ParseIntPipe({ optional: true })) pagina = 0,
    @Query('tamanhoPagina', new ParseIntPipe({ optional: true })) tamanhoPagina = 50,
    @Query('busca') busca = '',
    @Query('comAusencias', new ParseBoolPipe({ optional: true }))
    comAusencias = false,
  ) {
    return this.usuariosService.getMembros(
      pagina,
      tamanhoPagina,
      busca,
      comAusencias,
    );
  }

  @Put(':id/admin')
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: 'Atualiza dados de um usuário como administrador' })
  updateAdmin(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUsuarioAdminDto,
  ) {
    return this.usuariosService.updateAdmin(id, dto);
  }

  @Delete(':id/admin')
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: 'Exclui um usuário como administrador' })
  deleteAdmin(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: any) {
    return this.usuariosService.deleteAdmin(id, user.id);
  }

  @Get(':id')
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: 'Busca membro por ID' })
  getById(@Param('id', ParseIntPipe) id: number) {
    return this.usuariosService.getById(id);
  }
}
