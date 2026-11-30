import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { AvatarService } from '../../services/avatar.service';
import { PwaInstallService } from '../../services/pwa-install.service';

type Mode = 'login' | 'register' | 'forgot' | 'google-link';

interface GoogleIdentity {
  accounts: {
    id: {
      initialize(options: { client_id: string; callback: (response: { credential: string }) => void }): void;
      renderButton(element: HTMLElement, options: { theme: string; size: string; text: string; width: number }): void;
    };
  };
}

declare global {
  interface Window { google?: GoogleIdentity; }
}

@Component({
  selector: 'app-login',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent implements AfterViewInit, OnDestroy {
  @ViewChild('googleButton', { static: true }) googleButton!: ElementRef<HTMLElement>;
  readonly pwaInstall = inject(PwaInstallService);
  mode: Mode = 'login';
  loginForm: FormGroup;
  registerForm: FormGroup;
  forgotForm: FormGroup;
  googleLinkForm: FormGroup;
  isSubmitting = false;
  showPassword = false;
  showPasswordReg = false;
  errorMessage = '';
  avatarPreview: string | null = null;
  avatarError = '';
  // Post-action states
  registerEmailSent = false;
  forgotEmailSent = false;
  registeredEmail = '';
  googleEnabled = false;
  googleError = '';
  private googleCredential = '';
  private destroyed = false;
  private googleScriptTimeout?: number;

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private authService: AuthService,
    private avatarService: AvatarService,
    private zone: NgZone,
  ) {
    if (this.authService.isLoggedIn()) {
      this.router.navigate(['/inicio']);
    }
    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      senha: ['', [Validators.required, Validators.minLength(6)]],
    });
    this.registerForm = this.fb.group({
      nome: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      email: ['', [Validators.required, Validators.email]],
      senha: ['', [Validators.required, Validators.minLength(6)]],
      funcao: [''],
      ministerio: [''],
      avatar: [null],
    });
    this.forgotForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
    });
    this.googleLinkForm = this.fb.group({
      senha: ['', [Validators.required, Validators.minLength(6)]],
    });
  }

  ngAfterViewInit(): void {
    this.authService.googleConfig().subscribe({
      next: ({ data }) => {
        if (!data.clientId || this.destroyed) return;
        const clientId = data.clientId;
        this.googleEnabled = true;
        const initialize = () => {
          if (this.destroyed) return;
          if (!window.google) {
            this.googleError = 'Não foi possível carregar o login Google. Tente novamente mais tarde.';
            return;
          }
          this.googleError = '';
          window.google.accounts.id.initialize({
            client_id: clientId,
            callback: response => this.zone.run(() => {
              this.googleCredential = response.credential;
              this.submitGoogle();
            }),
          });
          window.google.accounts.id.renderButton(this.googleButton.nativeElement, {
            theme: 'outline', size: 'large', text: 'continue_with',
            width: Math.min(300, this.googleButton.nativeElement.clientWidth),
          });
        };
        if (window.google) {
          initialize();
          return;
        }
        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        this.googleScriptTimeout = window.setTimeout(() => {
          if (!this.destroyed) this.googleError = 'Não foi possível carregar o login Google. Tente novamente mais tarde.';
        }, 10000);
        script.onload = () => this.zone.run(() => {
          window.clearTimeout(this.googleScriptTimeout);
          initialize();
        });
        script.onerror = () => this.zone.run(() => {
          window.clearTimeout(this.googleScriptTimeout);
          if (!this.destroyed) this.googleError = 'Não foi possível carregar o login Google. Tente novamente mais tarde.';
        });
        document.head.appendChild(script);
      },
      error: () => { this.googleError = 'Não foi possível verificar a disponibilidade do login Google.'; },
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.googleCredential = '';
    window.clearTimeout(this.googleScriptTimeout);
  }

  submitGoogle(senha?: string): void {
    if (!this.googleCredential || this.isSubmitting) return;
    this.isSubmitting = true;
    this.errorMessage = '';
    this.authService.googleLogin(this.googleCredential, senha).subscribe({
      next: () => {
        this.isSubmitting = false;
        this.googleCredential = '';
        this.googleLinkForm.reset();
        this.router.navigate(['/inicio']);
      },
      error: err => {
        this.isSubmitting = false;
        if (err.status === 428) {
          this.mode = 'google-link';
          this.errorMessage = '';
        } else {
          this.errorMessage = err?.error?.mensagem ?? 'Não foi possível entrar com o Google.';
        }
      },
    });
  }

  confirmGoogleLink(): void {
    if (this.googleLinkForm.invalid) {
      this.googleLinkForm.markAllAsTouched();
      return;
    }
    this.submitGoogle(this.googleLinkForm.value.senha);
  }

  get activeForm(): FormGroup {
    if (this.mode === 'register') return this.registerForm;
    if (this.mode === 'forgot') return this.forgotForm;
    return this.loginForm;
  }

  switchMode(m: Mode): void {
    this.mode = m;
    this.errorMessage = '';
    this.showPassword = false;
    this.showPasswordReg = false;
    this.avatarError = '';
    this.registerEmailSent = false;
    this.forgotEmailSent = false;
    this.googleCredential = '';
    this.googleLinkForm.reset();
  }

  togglePassword(): void { this.showPassword = !this.showPassword; }
  togglePasswordReg(): void { this.showPasswordReg = !this.showPasswordReg; }

  async onRegisterAvatarSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.avatarError = '';
    try {
      this.avatarPreview = await this.avatarService.fromFile(file);
      this.registerForm.patchValue({ avatar: this.avatarPreview });
    } catch (error) {
      this.avatarError = error instanceof Error ? error.message : 'Não foi possível processar a imagem.';
    }
  }

  removeRegisterAvatar(): void {
    this.avatarPreview = null;
    this.registerForm.patchValue({ avatar: null });
    this.avatarError = '';
  }

  onSubmit(): void {
    const form = this.activeForm;
    if (form.invalid) { form.markAllAsTouched(); return; }

    this.isSubmitting = true;
    this.errorMessage = '';

    if (this.mode === 'login') {
      this.authService.login(this.loginForm.value).subscribe({
        next: () => { this.isSubmitting = false; this.router.navigate(['/inicio']); },
        error: (err: any) => {
          this.isSubmitting = false;
          this.errorMessage = err?.error?.mensagem ?? 'E-mail ou senha incorretos.';
        },
      });

    } else if (this.mode === 'register') {
      this.authService.register(this.registerForm.value).subscribe({
        next: () => {
          this.isSubmitting = false;
          this.registeredEmail = this.registerForm.value.email;
          this.registerEmailSent = true;
        },
        error: (err: any) => {
          this.isSubmitting = false;
          this.errorMessage = err?.error?.mensagem ?? 'Não foi possível criar a conta.';
        },
      });

    } else if (this.mode === 'forgot') {
      this.authService.forgotPassword(this.forgotForm.value.email).subscribe({
        next: () => { this.isSubmitting = false; this.forgotEmailSent = true; },
        error: () => { this.isSubmitting = false; this.forgotEmailSent = true; },
      });
    }
  }

  resendVerification(): void {
    this.authService.resendVerification(this.registeredEmail).subscribe();
  }

  get emailControl() { return this.activeForm.get('email'); }
  get senhaControl() { return this.activeForm.get('senha'); }
  get nomeControl()  { return this.registerForm.get('nome'); }
}

