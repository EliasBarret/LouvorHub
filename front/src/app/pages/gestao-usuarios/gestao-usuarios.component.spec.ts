import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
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

  beforeEach(() => {
    usuarios = jasmine.createSpyObj('UsuarioService', ['getUsuarios', 'updateUsuarioAdmin']);
    usuarios.getUsuarios.and.returnValue(of({
      data: { conteudo: [usuario], total: 1, pagina: 0, tamanhoPagina: 50 },
      sucesso: true, mensagem: '', timestamp: '',
    }));
    TestBed.configureTestingModule({
      imports: [GestaoUsuariosComponent],
      providers: [
        { provide: UsuarioService, useValue: usuarios },
        { provide: IgrejaService, useValue: { getIgrejas: () => of({ data: [] }) } },
        { provide: AuthService, useValue: { getUsuarioLogado: () => null } },
      ],
    });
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
