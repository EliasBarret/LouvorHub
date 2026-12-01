import { Body, Controller, Get, Post, Query, Request, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
/*
import { RegisterDto } from './dto/register.dto';
*/
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { Public } from '../common/decorators/public.decorator';

@ApiTags('Auth')
@Controller('api/auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  /*
  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Cadastrar novo usuário (envia e-mail de verificação)' })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }
  */

  // Ativo apenas com LOCAL_LOGIN_ENABLED=true fora de produção (ver AuthService.login).
  @Public()
  @Post('login')
  @ApiOperation({ summary: 'Login com e-mail e senha (somente dev local)' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Public()
  @Get('google/config')
  @ApiOperation({ summary: 'Consultar configuração pública do login Google' })
  googleConfig() {
    return { clientId: this.authService.googleClientId };
  }

  @Public()
  @Post('google')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Autenticar com uma credencial Google' })
  googleLogin(@Body() dto: GoogleLoginDto) {
    return this.authService.googleLogin(dto);
  }

  @Public()
  @Post('forgot-password')
  @ApiOperation({ summary: 'Solicitar senha provisória por e-mail' })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @Get('verify-email')
  @ApiOperation({ summary: 'Confirmar e-mail com token enviado por e-mail' })
  verifyEmail(@Query('token') token: string) {
    return this.authService.verifyEmail(token);
  }

  @Public()
  @Post('resend-verification')
  @ApiOperation({ summary: 'Reenviar e-mail de verificação' })
  resendVerification(@Body() body: { email: string }) {
    return this.authService.resendVerification(body.email);
  }

  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @Post('change-password')
  @ApiOperation({ summary: 'Alterar senha do usuário autenticado' })
  changePassword(@Request() req: any, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(req.user.id, dto);
  }
}
