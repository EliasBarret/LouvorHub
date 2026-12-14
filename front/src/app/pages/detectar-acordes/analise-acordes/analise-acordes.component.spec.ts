import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { NEVER, concat, of, throwError } from 'rxjs';
import { AnaliseAcordes } from '../../../models';
import { AcordesService } from '../../../services/acordes.service';
import { ArquivosAudioLocaisService } from '../../../services/arquivos-audio-locais.service';
import { AnaliseAcordesComponent, falhaDaAnalise } from './analise-acordes.component';

const BASE: AnaliseAcordes = {
  id: 7,
  origem: 'upload',
  youtubeId: null,
  linkReferencia: null,
  titulo: 'ensaio-domingo.m4a',
  duracaoSeg: 8,
  tomDetectado: 'C',
  bpm: 120,
  status: 'concluida',
  motivoFalha: null,
  criadoEm: '2026-12-14T12:00:00.000Z',
  atualizadoEm: '2026-12-14T12:00:00.000Z',
  hashArquivo: 'abc',
  mensagemErro: null,
  acordes: [
    { inicio: 0, fim: 2, acorde: 'C' },
    { inicio: 2, fim: 4, acorde: 'G' },
    { inicio: 4, fim: 6, acorde: 'Am' },
    { inicio: 6, fim: 8, acorde: 'F' },
  ],
  batidas: Array.from({ length: 16 }, (_, i) => i * 0.5),
  versaoAnalisador: 'chordino-1.0',
  iniciadoEm: '2026-12-14T12:00:00.000Z',
};

describe('AnaliseAcordesComponent', () => {
  let fixture: ComponentFixture<AnaliseAcordesComponent>;
  let el: HTMLElement;
  let router: Router;

  function criar(resultado: AnaliseAcordes | HttpErrorResponse): void {
    TestBed.configureTestingModule({
      imports: [AnaliseAcordesComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '7' })) } },
        {
          provide: AcordesService,
          useValue: {
            // Como o polling real: segue aberto enquanto a análise está em andamento.
            acompanhar: () => {
              if (resultado instanceof HttpErrorResponse) return throwError(() => resultado);
              return resultado.status === 'concluida' || resultado.status === 'falhou'
                ? of(resultado)
                : concat(of(resultado), NEVER);
            },
          },
        },
        { provide: ArquivosAudioLocaisService, useValue: { obter: () => null, guardar: () => undefined } },
      ],
    });
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(AnaliseAcordesComponent);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  function texto(seletor: string): string {
    return el.querySelector(seletor)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  }

  function botao(rotulo: string): HTMLButtonElement | undefined {
    return Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes(rotulo));
  }

  function acordesDaGrade(): string[] {
    return Array.from(el.querySelectorAll('.c-ac')).map((b) => b.textContent?.replace(/\s+/g, '') ?? '');
  }

  it('mostra o acompanhamento enquanto processa', () => {
    criar({ ...BASE, origem: 'youtube', youtubeId: 'jNQXAC9IVRw', status: 'processando', acordes: null });
    expect(texto('.cartao h2')).toBe('Analisando a música…');
    expect(texto('.etapa.atual')).toContain('Baixando o áudio');
    expect(texto('.aviso')).toContain('avisamos por notificação');
    expect(el.querySelector('.aviso.alerta')).toBeNull();
  });

  it('na falha de download do YouTube, sugere enviar o arquivo com o link como referência', () => {
    criar({ ...BASE, origem: 'youtube', youtubeId: 'jNQXAC9IVRw', status: 'falhou', motivoFalha: 'download_bloqueado' });
    expect(texto('.aviso.perigo')).toContain('Não conseguimos baixar o áudio');
    const enviar = botao('Enviar arquivo de áudio')!;
    expect(enviar.classList).toContain('btn-pri');
    expect(botao('Tentar novamente')).toBeDefined();

    enviar.click();
    expect(router.navigate).toHaveBeenCalledWith(['/acordes'], {
      queryParams: { enviar: 1, link: 'https://www.youtube.com/watch?v=jNQXAC9IVRw' },
    });
  });

  it('não oferece repetir quando o arquivo é inválido', () => {
    criar({ ...BASE, status: 'falhou', motivoFalha: 'formato_invalido', acordes: null });
    expect(texto('.aviso.perigo')).toContain('Não conseguimos ler este arquivo');
    expect(botao('Tentar novamente')).toBeUndefined();
    expect(botao('Enviar outro arquivo')).toBeDefined();
  });

  it('404 vira "Análise não encontrada"', () => {
    criar(new HttpErrorResponse({ status: 404 }));
    expect(texto('.cartao h2')).toBe('Análise não encontrada');
  });

  it('upload sem o arquivo na sessão: grade disponível, play desativado e pede o arquivo', () => {
    criar(BASE);
    expect(texto('.audio-card.reabrir')).toContain('selecione o arquivo');
    expect(acordesDaGrade()).toEqual(['C', 'G', 'Am', 'F']);
    expect(el.querySelector<HTMLButtonElement>('.play')!.disabled).toBeTrue();
    expect(el.querySelectorAll('.compasso').length).toBe(4);
  });

  it('transpor e capotraste mudam os acordes exibidos', () => {
    criar(BASE);
    el.querySelector<HTMLButtonElement>('.ctl-full [aria-label="Subir meio tom"]')!.click();
    el.querySelector<HTMLButtonElement>('.ctl-full [aria-label="Subir meio tom"]')!.click();
    fixture.detectChanges();
    expect(acordesDaGrade()).toEqual(['D', 'A', 'Bm', 'G']);
    expect(texto('.pl-tags .tag')).toContain('Tom D');

    el.querySelector<HTMLButtonElement>('.ctl-full [aria-label="Aumentar capotraste"]')!.click();
    el.querySelector<HTMLButtonElement>('.ctl-full [aria-label="Aumentar capotraste"]')!.click();
    fixture.detectChanges();
    // Som em D com capo 2: formas de C.
    expect(acordesDaGrade()).toEqual(['C', 'G', 'Am', 'F']);
    expect(texto('.ctl-full')).toContain('formas de C');
  });

  it('A–B marca o início e o fim pelo compasso atual e depois desliga', () => {
    criar(BASE);
    const loop = () => botao('A–')!;
    loop().click();
    fixture.detectChanges();
    expect(loop().textContent?.trim()).toBe('A–…');
    loop().click();
    fixture.detectChanges();
    expect(loop().textContent?.trim()).toBe('A–B');
    expect(loop().title).toContain('0:00 → 0:02');
    expect(el.querySelector('.progresso-pl .loop')).not.toBeNull();
    loop().click();
    fixture.detectChanges();
    expect(el.querySelector('.progresso-pl .loop')).toBeNull();
  });

  it('troca os controles completos pelos compactos em tela estreita', () => {
    criar(BASE);
    const display = (seletor: string) => getComputedStyle(el.querySelector(seletor)!).display;

    el.style.width = '1000px';
    el.style.height = '700px';
    expect(display('.ctl-full')).toBe('flex');
    expect(display('.ctl-compacto')).toBe('none');
    expect(display('.resumo')).toBe('grid');

    el.style.width = '390px';
    expect(display('.ctl-full')).toBe('none');
    expect(display('.ctl-compacto')).toBe('flex');
    expect(display('.resumo')).toBe('none');
  });
});

describe('falhaDaAnalise', () => {
  it('usa a mensagem genérica sem motivo', () => {
    expect(falhaDaAnalise(null).titulo).toContain('Algo deu errado');
    expect(falhaDaAnalise('tempo_esgotado').titulo).toContain('demorou demais');
  });
});
