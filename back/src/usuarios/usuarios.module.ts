import { Module } from '@nestjs/common';
import { UsuariosController } from './usuarios.controller';
import { UsuariosService } from './usuarios.service';
import { AdminGuard } from '../common/guards/admin.guard';

@Module({
  controllers: [UsuariosController],
  providers: [UsuariosService, AdminGuard],
  exports: [UsuariosService],
})
export class UsuariosModule {}
