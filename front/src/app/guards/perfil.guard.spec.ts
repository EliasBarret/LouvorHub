import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { Observable, firstValueFrom, of, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { UsuarioService } from '../services/usuario.service';
import { pastorAdminGuard } from './perfil.guard';

describe('pastorAdminGuard', () => {
  let auth: jasmine.SpyObj<AuthService>;
  let usuarios: jasmine.SpyObj<UsuarioService>;

  beforeEach(() => {
    auth = jasmine.createSpyObj('AuthService', ['getUsuarioLogado', 'updateUsuarioCache']);
    usuarios = jasmine.createSpyObj('UsuarioService', ['getUsuarioLogado']);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        { provide: UsuarioService, useValue: usuarios },
      ],
    });
  });

  const executar = () =>
    TestBed.runInInjectionContext(() => pastorAdminGuard({} as any, {} as any));

  const resolver = async (resultado: unknown) =>
    resultado instanceof Observable ? firstValueFrom(resultado) : resultado;

  it('libera o pastor pelo perfil guardado, sem consultar o back', async () => {
    auth.getUsuarioLogado.and.returnValue({ id: 1, perfil: 'Pastor' } as any);

    expect(await resolver(executar())).toBeTrue();
    expect(usuarios.getUsuarioLogado).not.toHaveBeenCalled();
  });

  it('libera quem foi promovido a pastor depois do login e atualiza o cache', async () => {
    auth.getUsuarioLogado.and.returnValue({ id: 1, perfil: 'Musico' } as any);
    const atual = { id: 1, perfil: 'Pastor' } as any;
    usuarios.getUsuarioLogado.and.returnValue(of({ sucesso: true, mensagem: '', data: atual } as any));

    expect(await resolver(executar())).toBeTrue();
    expect(auth.updateUsuarioCache).toHaveBeenCalledWith(atual);
  });

  it('redireciona para o início quem continua sem permissão ou quando o back falha', async () => {
    auth.getUsuarioLogado.and.returnValue({ id: 1, perfil: 'Musico' } as any);
    usuarios.getUsuarioLogado.and.returnValue(of({ sucesso: true, mensagem: '', data: { id: 1, perfil: 'Musico' } } as any));
    const negado = await resolver(executar());
    expect(negado instanceof UrlTree).toBeTrue();
    expect(TestBed.inject(Router).serializeUrl(negado as UrlTree)).toBe('/inicio');

    usuarios.getUsuarioLogado.and.returnValue(throwError(() => new Error('offline')));
    expect((await resolver(executar())) instanceof UrlTree).toBeTrue();
  });
});
