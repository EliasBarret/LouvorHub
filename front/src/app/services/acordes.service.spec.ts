import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { mensagemDeFalhaNoEnvio } from '../pages/detectar-acordes/enviar-audio/enviar-audio.component';
import { AcordesService } from './acordes.service';

describe('AcordesService.analisarUpload', () => {
  let servico: AcordesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    servico = TestBed.inject(AcordesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('envia o arquivo sem passar pelo service worker (ngsw-bypass)', () => {
    const arquivo = new File(['audio'], 'ensaio.m4a', { type: 'audio/mp4' });
    servico.analisarUpload(arquivo, ' https://youtu.be/jNQXAC9IVRw ').subscribe();

    const req = http.expectOne((r) => r.url === `${environment.apiUrl}/acordes/upload`);
    expect(req.request.method).toBe('POST');
    expect(req.request.params.get('ngsw-bypass')).toBe('true');
    expect(req.request.reportProgress).toBeTrue();
    const corpo = req.request.body as FormData;
    expect((corpo.get('arquivo') as File).name).toBe('ensaio.m4a');
    expect(corpo.get('linkReferencia')).toBe('https://youtu.be/jNQXAC9IVRw');
    req.flush({ data: null });
  });
});

describe('mensagemDeFalhaNoEnvio', () => {
  const erro = (status: number, mensagem?: string) =>
    new HttpErrorResponse({ status, error: mensagem ? { mensagem } : null });

  it('troca o erro técnico de multipart por uma frase legível', () => {
    expect(mensagemDeFalhaNoEnvio(erro(400, 'Multipart: Unexpected end of form'), '20 MB')).toBe(
      'O arquivo não chegou completo ao servidor. Tente enviar de novo.',
    );
  });

  it('trata limite, falta de conexão e mantém as mensagens da API', () => {
    expect(mensagemDeFalhaNoEnvio(erro(413), '20 MB')).toBe('O arquivo passa do limite de 20 MB.');
    expect(mensagemDeFalhaNoEnvio(erro(0), '20 MB')).toContain('Sem conexão');
    expect(mensagemDeFalhaNoEnvio(erro(429, 'Limite diário atingido.'), '20 MB')).toBe('Limite diário atingido.');
    expect(mensagemDeFalhaNoEnvio(erro(500), '20 MB')).toBe('Não foi possível enviar o áudio. Tente novamente.');
  });
});
