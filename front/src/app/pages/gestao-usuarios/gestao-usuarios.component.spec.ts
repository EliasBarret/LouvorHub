import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, PageResponse, Usuario } from '../../models';
import { AuthService } from '../../services/auth.service';
import { IgrejaService } from '../../services/igreja.service';
import { UsuarioService } from '../../services/usuario.service';
import { GestaoUsuariosComponent } from './gestao-usuarios.component';

describe('GestaoUsuariosComponent', () => {
  const usuario: Usuario = {
    id: 1, nome: 'Ana', primeiroNome: 'Ana', email: 'ana@example.com',
    iniciais: 'A', funcao: 'Vocalista', ministerio: 'Louvor', avatar: null,
  };
  let usuarios: jasmine.SpyObj<UsuarioService>;
  let http: HttpTestingController;

  beforeEach(() => {
    usuarios = jasmine.createSpyObj('UsuarioService', ['getUsuarios', 'updateUsuarioAdmin']);
    usuarios.getUsuarios.and.returnValue(of({
      data: { conteudo: [usuario], total: 1, pagina: 0, tamanhoPagina: 50 },
      sucesso: true, mensagem: '', timestamp: '',
    }));
    TestBed.configureTestingModule({
      imports: [GestaoUsuariosComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: UsuarioService, useValue: usuarios },
        { provide: IgrejaService, useValue: { getIgrejas: () => of({ data: [] }) } },
        { provide: AuthService, useValue: { getUsuarioLogado: () => null } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('carrega sob demanda e mostra no cartão certo as datas e as observações de cada ausência', () => {
    const fixture = TestBed.createComponent(GestaoUsuariosComponent);
    fixture.detectChanges();
    const pagina: HTMLElement = fixture.nativeElement;
    const seletor = 'button[aria-label="Ver ausências de Ana"]';
    expect(pagina.querySelector(seletor)).toBeNull();
    const outroUsuario = { ...usuario, id: 2, nome: 'Bruno' };
    usuarios.getUsuarios.and.returnValue(of({
      data: { conteudo: [outroUsuario, usuario], total: 2, pagina: 0, tamanhoPagina: 50 },
      sucesso: true, mensagem: '', timestamp: '',
    }));
    fixture.componentInstance.filtrarAusencias(true);
    fixture.detectChanges();
    http.expectNone(() => true);

    pagina.querySelector<HTMLButtonElement>(seletor)!.click();
    fixture.detectChanges();
    expect(pagina.querySelector('[role="status"]')?.textContent).toContain('Carregando ausências');
    http.expectOne({ method: 'GET', url: `${environment.apiUrl}/usuarios/1/indisponibilidades` }).flush({
      sucesso: true,
      data: [
        { id: 5, dataInicio: '2024-12-28', dataFim: '2025-01-03', motivo: 'Viagem', criadoEm: '2024-11-01' },
        { id: 9, dataInicio: '2027-01-10', dataFim: '2027-01-10', motivo: null, criadoEm: '2026-12-01' },
      ],
    });
    fixture.detectChanges();

    const cartoes = pagina.querySelectorAll('.user-card');
    expect(cartoes[0].querySelector('.absence-history')).toBeNull();
    const periodos = cartoes[1].querySelectorAll('.absence-history li');
    expect(periodos.length).toBe(2);
    expect(periodos[0].textContent).toContain('28/12/2024 a 03/01/2025');
    expect(periodos[0].textContent).toContain('Observação: Viagem');
    expect(periodos[1].textContent).toContain('10/01/2027');
    expect(periodos[1].textContent).toContain('Sem observação informada.');
    pagina.querySelector<HTMLButtonElement>('button[aria-label="Ocultar ausências de Ana"]')!.click();
    fixture.detectChanges();
    expect(pagina.querySelector('.absence-history')).toBeNull();
  });

  it('mostra o erro da consulta e permite tentar de novo se a ausência tiver sido removida', () => {
    const fixture = TestBed.createComponent(GestaoUsuariosComponent);
    fixture.detectChanges();
    fixture.componentInstance.filtrarAusencias(true);
    fixture.detectChanges();
    const pagina: HTMLElement = fixture.nativeElement;
    pagina.querySelector<HTMLButtonElement>('button[aria-label="Ver ausências de Ana"]')!.click();
    fixture.detectChanges();
    const url = `${environment.apiUrl}/usuarios/1/indisponibilidades`;
    http.expectOne(url).flush({ mensagem: 'Falha ao consultar histórico' }, { status: 503, statusText: 'Indisponível' });
    fixture.detectChanges();
    expect(pagina.querySelector('[role="alert"]')?.textContent).toContain('Falha ao consultar histórico');

    pagina.querySelector<HTMLButtonElement>('.absence-history button')!.click();
    fixture.detectChanges();
    http.expectOne(url).flush({ sucesso: true, data: [] });
    fixture.detectChanges();
    expect(pagina.querySelector('.absence-history')?.textContent).toContain('Nenhuma ausência registrada.');
    expect(pagina.querySelector('[role="alert"]')).toBeNull();
  });

  it('ao marcar o filtro, volta à primeira página, mantém a busca e mostra o resultado filtrado', () => {
    const fixture = TestBed.createComponent(GestaoUsuariosComponent);
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    componente.busca = 'Ana';
    componente.pagina = 2;
    usuarios.getUsuarios.and.returnValue(of({
      data: { conteudo: [], total: 0, pagina: 0, tamanhoPagina: 50 },
      sucesso: true, mensagem: '', timestamp: '',
    }));

    const filtro: HTMLInputElement =
      fixture.nativeElement.querySelector('input[name="somenteComAusencias"]');
    filtro.click();
    fixture.detectChanges();

    expect(usuarios.getUsuarios).toHaveBeenCalledWith(0, 50, 'Ana', true);
    expect(fixture.nativeElement.textContent).toContain('Nenhum usuário com ausências registradas');
    expect(fixture.nativeElement.querySelector('.user-card')).toBeNull();
  });

  it('ignora respostas de uma consulta anterior ao desmarcar o filtro', () => {
    const fixture = TestBed.createComponent(GestaoUsuariosComponent);
    fixture.detectChanges();
    const respostaFiltrada = new Subject<ApiResponse<PageResponse<Usuario>>>();
    usuarios.getUsuarios.and.returnValue(respostaFiltrada);
    fixture.componentInstance.filtrarAusencias(true);
    usuarios.getUsuarios.and.returnValue(of({
      data: { conteudo: [usuario], total: 1, pagina: 0, tamanhoPagina: 50 },
      sucesso: true, mensagem: '', timestamp: '',
    }));
    fixture.componentInstance.filtrarAusencias(false);
    respostaFiltrada.next({
      data: { conteudo: [], total: 0, pagina: 0, tamanhoPagina: 50 },
      sucesso: true, mensagem: '', timestamp: '',
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.user-card')?.textContent).toContain('Ana');
  });

  it('fecha a edição somente após salvar e mostra os dados atualizados', () => {
    const resposta = new Subject<ApiResponse<Usuario>>();
    usuarios.updateUsuarioAdmin.and.returnValue(resposta);
    const fixture = TestBed.createComponent(GestaoUsuariosComponent);
    fixture.detectChanges();
    fixture.componentInstance.editarUsuario(usuario);
    fixture.componentInstance.salvar();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();
    expect(fixture.componentInstance.salvando).toBeTrue();

    resposta.next({
      data: { ...usuario, funcao: 'Tecladista' }, sucesso: true, mensagem: '', timestamp: '',
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Tecladista');
    expect(fixture.nativeElement.textContent).toContain('Dados do usuário atualizados com sucesso.');
  });

  it('mantém a edição aberta e mostra o erro quando o salvamento falha', () => {
    usuarios.updateUsuarioAdmin.and.returnValue(throwError(() => ({ error: { message: 'Falha ao salvar' } })));
    const fixture = TestBed.createComponent(GestaoUsuariosComponent);
    fixture.detectChanges();
    fixture.componentInstance.editarUsuario(usuario);
    fixture.componentInstance.salvar();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Falha ao salvar');
    expect(fixture.componentInstance.salvando).toBeFalse();
  });

  it('mantém a edição aberta quando a resposta informa falha', () => {
    usuarios.updateUsuarioAdmin.and.returnValue(of({
      data: usuario, sucesso: false, mensagem: 'Alteração recusada', timestamp: '',
    }));
    const fixture = TestBed.createComponent(GestaoUsuariosComponent);
    fixture.detectChanges();
    fixture.componentInstance.editarUsuario(usuario);
    fixture.componentInstance.salvar();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Alteração recusada');
    expect(fixture.componentInstance.salvando).toBeFalse();
  });
});
