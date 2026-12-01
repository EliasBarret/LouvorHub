import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { AvatarService } from '../../services/avatar.service';
import { PwaInstallService } from '../../services/pwa-install.service';
import { LoginComponent } from './login.component';
import { ApiResponse, AuthData } from '../../models';

describe('LoginComponent - Google', () => {
  let auth: jasmine.SpyObj<AuthService>;
  let config: Subject<ApiResponse<{ clientId: string | null }>>;
  let callback: (response: { credential: string }) => void;
  const originalGoogle = window.google;

  beforeEach(() => {
    config = new Subject();
    auth = jasmine.createSpyObj('AuthService', ['isLoggedIn', 'googleConfig', 'googleLogin']);
    auth.isLoggedIn.and.returnValue(false);
    auth.googleConfig.and.returnValue(config);
    window.google = {
      accounts: {
        id: {
          initialize: options => { callback = options.callback; },
          renderButton: () => {},
        },
      },
    };
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        { provide: AvatarService, useValue: {} },
        { provide: PwaInstallService, useValue: { emModoApp: () => true } },
      ],
    });
  });

  afterEach(() => { window.google = originalGoogle; });

  it('solicita a senha existente e permite corrigir antes de entrar', () => {
    const fixture = TestBed.createComponent(LoginComponent);
    const navigate = spyOn(TestBed.inject(Router), 'navigate');
    fixture.detectChanges();
    config.next({ data: { clientId: 'client-id' }, sucesso: true, mensagem: '', timestamp: '' });
    auth.googleLogin.and.returnValues(
      throwError(() => ({ status: 428 })),
      throwError(() => ({ status: 401, error: { mensagem: 'Senha incorreta.' } })),
      of({ data: {} as AuthData, sucesso: true, mensagem: '', timestamp: '' }),
    );

    callback({ credential: 'credencial' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Vincular conta Google');
    fixture.componentInstance.googleLinkForm.setValue({ senha: 'incorreta' });
    fixture.componentInstance.confirmGoogleLink();
    expect(fixture.componentInstance.errorMessage).toBe('Senha incorreta.');
    fixture.componentInstance.googleLinkForm.setValue({ senha: 'correta' });
    fixture.componentInstance.confirmGoogleLink();
    expect(auth.googleLogin).toHaveBeenCalledWith('credencial', 'correta');
    expect(navigate).toHaveBeenCalledWith(['/inicio']);
  });

  it('informa falha ao consultar a configuração e mantém somente o acesso Google', () => {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    config.error(new Error('indisponível'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Não foi possível verificar a disponibilidade do login Google.');
    expect(fixture.nativeElement.textContent).toContain('Entre ou crie sua conta');
    expect(fixture.nativeElement.querySelector('input[type="email"]')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Criar nova conta');
  });

  it('não exibe texto solto no cartão de login', () => {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();

    const card: HTMLElement = fixture.nativeElement.querySelector('.login-card');
    const strayText = Array.from(card.childNodes)
      .filter(node => node.nodeType === Node.TEXT_NODE)
      .map(node => node.textContent?.trim())
      .filter(Boolean);

    expect(strayText).toEqual([]);
  });
});
