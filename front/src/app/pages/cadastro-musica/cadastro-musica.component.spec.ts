import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { throwError } from 'rxjs';
import { CatalogoService } from '../../services/catalogo.service';
import { MusicaService } from '../../services/musica.service';
import { botao, musicaDe, resposta } from '../nova-escala/etapas/store-de-teste';
import { EscalaEmAndamento, EscalaEmAndamentoService } from '../nova-escala/escala-em-andamento.service';
import { rascunhoVazio } from '../nova-escala/nova-escala.dominio';
import { CadastroMusicaComponent } from './cadastro-musica.component';

describe('CadastroMusicaComponent aberto a partir de uma escala', () => {
  const escala: EscalaEmAndamento = {
    rascunho: rascunhoVazio(),
    rotulo: 'Culto da Manhã · Dom 06/12',
    returnUrl: '/repertorios',
    musicaIds: [],
    guardadaEm: 0,
  };
  let fixture: ComponentFixture<CadastroMusicaComponent>;
  let musicas: jasmine.SpyObj<MusicaService>;
  let escalaEmAndamento: jasmine.SpyObj<EscalaEmAndamentoService>;
  let router: Router;

  const raiz = (): HTMLElement => fixture.nativeElement;
  const tela = (): string => raiz().textContent?.replace(/\s+/g, ' ') ?? '';
  const tocar = (texto: string): void => {
    botao(raiz(), texto).click();
    fixture.detectChanges();
  };
  const preencher = (placeholder: string, valor: string): void => {
    const campo = raiz().querySelector<HTMLInputElement>(`input[placeholder="${placeholder}"]`) as HTMLInputElement;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
  };

  beforeEach(() => {
    musicas = jasmine.createSpyObj<MusicaService>('MusicaService', ['getTons', 'createMusica']);
    musicas.getTons.and.returnValue(resposta(['C', 'G']));
    escalaEmAndamento = jasmine.createSpyObj<EscalaEmAndamentoService>('EscalaEmAndamentoService', ['ler', 'incluirMusica', 'voltar']);
    escalaEmAndamento.ler.and.returnValue(escala);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: MusicaService, useValue: musicas },
        { provide: CatalogoService, useValue: {} },
        { provide: EscalaEmAndamentoService, useValue: escalaEmAndamento },
      ],
    });
    router = TestBed.inject(Router);
    spyOn(router, 'navigate');
    spyOn(router, 'navigateByUrl');
    fixture = TestBed.createComponent(CadastroMusicaComponent);
    fixture.detectChanges();
    preencher('Ex.: Bondade de Deus', 'Ousado Amor');
    preencher('Ex.: Fernandinho', 'Isaías Saad');
    fixture.detectChanges();
  });

  it('salva, separa a música para a escala e espera a pessoa escolher voltar', fakeAsync(() => {
    expect(tela()).toContain('Ao salvar, a música entra na escala Culto da Manhã · Dom 06/12.');
    musicas.createMusica.and.returnValue(resposta(musicaDe(42, { titulo: 'Ousado Amor' })));

    tocar('Salvar na biblioteca');
    tick(1000);

    expect(escalaEmAndamento.incluirMusica).toHaveBeenCalledOnceWith(42);
    expect(router.navigate).not.toHaveBeenCalled();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(tela()).toContain('Música salva na biblioteca. Ela entra na escala quando você voltar.');
    expect(raiz().querySelector('a[href="/musicas/adicionar"]')?.textContent).toContain('Adicionar outra');

    tocar('Voltar à escala');
    expect(escalaEmAndamento.voltar).toHaveBeenCalledOnceWith(escala);
  }));

  it('com a música já na biblioteca, usa a existente na escala em vez de abrir a edição', () => {
    musicas.createMusica.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { mensagem: 'Esta música já está na biblioteca.', data: { musicaId: 7 } },
          }),
      ),
    );

    tocar('Salvar na biblioteca');
    expect(raiz().querySelector('a[href="/musicas/7/editar"]')).toBeNull();
    tocar('Usar na escala');

    expect(escalaEmAndamento.incluirMusica).toHaveBeenCalledOnceWith(7);
    expect(tela()).toContain('A música da biblioteca entra na escala quando você voltar.');
    expect(tela()).not.toContain('Esta música já está na biblioteca.');
    expect(botao(raiz(), 'Voltar à escala')).toBeTruthy();
  });
});
