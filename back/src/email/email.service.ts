import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class EmailService implements OnModuleInit {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private from = 'RecPlay <louvorhub@gmail.com>';

  constructor(private config: ConfigService) {}

  onModuleInit() {
    const user = this.config.get<string>('SMTP_USER', 'louvorhub@gmail.com');
    const pass = this.config.get<string>('SMTP_PASS');
    const host = this.config.get<string>('SMTP_HOST', 'smtp.gmail.com');
    const port = Number(this.config.get<string>('SMTP_PORT', '587'));

    if (!pass || !user || !Number.isInteger(port) || port < 1 || port > 65535) {
      this.logger.error(
        'SMTP não configurado corretamente. Defina SMTP_USER, SMTP_PASS e uma SMTP_PORT válida.',
      );
      return;
    }

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS: true,
      auth: { user, pass },
    });
    this.from = this.config.get<string>('SMTP_FROM', `RecPlay <${user}>`);
    this.logger.log(`SMTP configurado (from=${this.from})`);
  }

  async sendVerificationEmail(nome: string, email: string, token: string): Promise<void> {
    const appUrl = this.config.get<string>('APP_URL', 'http://localhost:4200');
    const link = `${appUrl}/verificar-email?token=${token}`;

    await this.send({
      to: email,
      subject: 'Confirme seu e-mail - RecPlay',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #1f2937;">
          <h2 style="color: #27272a;">Bem-vindo ao RecPlay, ${this.escape(nome)}!</h2>
          <p>Obrigado por se cadastrar. Para ativar sua conta, confirme seu e-mail clicando no botão abaixo:</p>
          <p style="text-align: center; margin: 32px 0;">
            <a href="${link}" style="background:#27272a;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;display:inline-block;">
              Confirmar e-mail
            </a>
          </p>
          <p>Ou copie e cole este link no navegador:</p>
          <p><a href="${link}">${link}</a></p>
          <p style="color:#6b7280;font-size:13px;">Este link expira em 24 horas. Se você não criou uma conta, ignore este e-mail.</p>
          <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;" />
          <p style="color:#6b7280;font-size:12px;">RecPlay — gestão de louvor para igrejas</p>
        </div>
      `,
      text: `Olá, ${nome}!\n\nObrigado por se cadastrar no RecPlay. Acesse o link abaixo para confirmar seu e-mail:\n\n${link}\n\nEste link expira em 24 horas. Se você não criou uma conta, ignore este e-mail.\n\nRecPlay`,
    });
  }

  async sendPasswordResetEmail(nome: string, email: string, senhaProvisoria: string): Promise<void> {
    const appUrl = this.config.get<string>('APP_URL', 'http://localhost:4200');

    await this.send({
      to: email,
      subject: 'Sua senha provisória - RecPlay',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #1f2937;">
          <h2 style="color: #27272a;">Redefinição de senha</h2>
          <p>Olá, ${this.escape(nome)}!</p>
          <p>Recebemos uma solicitação de redefinição de senha. Use a senha provisória abaixo para acessar sua conta e, em seguida, altere-a em <strong>Meu Perfil</strong>:</p>
          <p style="text-align:center;margin:24px 0;">
            <code style="background:#f3f4f6;padding:12px 20px;border-radius:8px;font-size:18px;letter-spacing:2px;">${senhaProvisoria}</code>
          </p>
          <p style="text-align:center;margin:24px 0;">
            <a href="${appUrl}/login" style="background:#27272a;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;display:inline-block;">
              Acessar RecPlay
            </a>
          </p>
          <p style="color:#6b7280;font-size:13px;">Esta senha expira em 2 horas. Se você não solicitou a redefinição, ignore este e-mail — sua senha atual continua válida.</p>
          <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;" />
          <p style="color:#6b7280;font-size:12px;">RecPlay — gestão de louvor para igrejas</p>
        </div>
      `,
      text: `Olá, ${nome}!\n\nRecebemos uma solicitação de redefinição de senha. Use a senha provisória abaixo para acessar sua conta e, em seguida, altere-a em Meu Perfil.\n\nSenha provisória: ${senhaProvisoria}\n\nAcesse: ${appUrl}/login\n\nEsta senha expira em 2 horas. Se você não solicitou a redefinição, ignore este e-mail.\n\nRecPlay`,
    });
  }

  private async send(params: { to: string; subject: string; html: string; text: string }): Promise<void> {
    if (!this.transporter) {
      const message = 'SMTP não configurado. Verifique as variáveis de ambiente.';
      this.logger.error(message);
      throw new Error(message);
    }

    try {
      const result = await this.transporter.sendMail({
        from: this.from,
        to: params.to,
        subject: params.subject,
        html: params.html,
        text: params.text,
      });

      this.logger.log(`E-mail enviado para ${params.to} ("${params.subject}") id=${result.messageId}`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Falha ao enviar e-mail para ${params.to} ("${params.subject}"): ${message}`);
      throw err;
    }
  }

  private escape(input: string): string {
    return String(input ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}
