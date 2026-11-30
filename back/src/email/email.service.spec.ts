import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { EmailService } from './email.service';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

describe('EmailService', () => {
  const sendMail = jest.fn();
  const createTransport = nodemailer.createTransport as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    createTransport.mockReturnValue({ sendMail });
    sendMail.mockResolvedValue({ messageId: 'message-id' });
  });

  it('envia a senha provisória pelo Gmail com TLS e a URL configurada', async () => {
    const service = new EmailService(new ConfigService({
      SMTP_PASS: 'senha-de-app',
      APP_URL: 'https://app.example.com',
    }));
    service.onModuleInit();

    await service.sendPasswordResetEmail('Pessoa', 'pessoa@example.com', 'abc123');

    expect(createTransport).toHaveBeenCalledWith({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      requireTLS: true,
      auth: { user: 'louvorhub@gmail.com', pass: 'senha-de-app' },
    });
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({
      from: 'RecPlay <louvorhub@gmail.com>',
      to: 'pessoa@example.com',
      text: expect.stringContaining('https://app.example.com/login'),
      html: expect.stringContaining('abc123'),
    }));
  });

  it('usa TLS direto na porta 465 e respeita o remetente configurado', async () => {
    const service = new EmailService(new ConfigService({
      SMTP_USER: 'louvorhub@gmail.com',
      SMTP_PASS: 'senha-de-app',
      SMTP_PORT: '465',
      SMTP_FROM: 'LouvorHub <louvorhub@gmail.com>',
    }));
    service.onModuleInit();
    await service.sendVerificationEmail('Pessoa', 'pessoa@example.com', 'token');

    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ port: 465, secure: true }));
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({
      from: 'LouvorHub <louvorhub@gmail.com>',
      text: expect.stringContaining('/verificar-email?token=token'),
    }));
  });

  it('informa falhas de configuração e de envio', async () => {
    const unconfigured = new EmailService(new ConfigService({}));
    unconfigured.onModuleInit();
    await expect(unconfigured.sendPasswordResetEmail('Pessoa', 'pessoa@example.com', 'abc123'))
      .rejects.toThrow('SMTP não configurado');
    expect(createTransport).not.toHaveBeenCalled();

    const service = new EmailService(new ConfigService({ SMTP_PASS: 'senha-de-app' }));
    service.onModuleInit();
    sendMail.mockRejectedValue(new Error('SMTP indisponível'));
    await expect(service.sendPasswordResetEmail('Pessoa', 'pessoa@example.com', 'abc123'))
      .rejects.toThrow('SMTP indisponível');
  });
});
