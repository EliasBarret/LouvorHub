import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MockApiService } from '../../services/mock-api.service';
import { AuthService } from '../../services/auth.service';
import { UsuarioService } from '../../services/usuario.service';
import { AvatarService } from '../../services/avatar.service';
import { Usuario, PerfilStats } from '../../models';
import { IndisponibilidadesCardComponent } from './indisponibilidades-card/indisponibilidades-card.component';
import { PushNotificationCardComponent } from './push-notification-card/push-notification-card.component';

@Component({
  selector: 'app-meu-perfil',
  imports: [CommonModule, ReactiveFormsModule, IndisponibilidadesCardComponent, PushNotificationCardComponent],
  templateUrl: './meu-perfil.component.html',
  styleUrl: './meu-perfil.component.scss'
})
export class MeuPerfilComponent implements OnInit {
  usuario: Usuario | null = null;
  editMode = false;
  isSaving = false;
  saveSuccess = false;
  saveError = '';
  avatarError = '';
  editAvatar: string | null = null;
  noInstrumentoError = false;
  form!: FormGroup;

  // Change password
  showChangePassword = false;
  pwForm!: FormGroup;
  isSavingPw = false;
  pwSuccess = false;
  pwErrorMessage = '';
  showPwAtual = false;
  showPwNova = false;

  readonly INSTRUMENTOS_DISPONIVEIS = [
    'Violão', 'Guitarra', 'Baixo', 'Bateria', 'Teclado',
    'Voz', 'Flauta', 'Saxofone', 'Trompete', 'Violino', 'Percussão',
  ];

  stats: { label: string; value: number; icon: string }[] = [
    { label: 'Cultos participados', value: 0, icon: 'event_available' },
    { label: 'Músicas confirmadas', value: 0, icon: 'library_music' },
    { label: 'Repertórios', value: 0, icon: 'queue_music' },
  ];

  constructor(
    private api: MockApiService,
    private fb: FormBuilder,
    private authService: AuthService,
    private usuarioService: UsuarioService,
    private avatarService: AvatarService,
  ) {}

  ngOnInit(): void {
    this.usuario = this.authService.getUsuarioLogado();
    this.api.getUsuarioLogado().subscribe(res => {
      this.usuario = res.data;
      this.buildForm();
    });
    this.usuarioService.getPerfilStats().subscribe(s => {
      this.stats = [
        { label: 'Cultos participados', value: s.cultosParticipados, icon: 'event_available' },
        { label: 'Músicas confirmadas', value: s.musicasConfirmadas, icon: 'library_music' },
        { label: 'Repertórios', value: s.repertorios, icon: 'queue_music' },
      ];
    });
    this.pwForm = this.fb.group({
      senhaAtual: ['', Validators.required],
      novaSenha: ['', [Validators.required, Validators.minLength(6)]],
    });
  }

  private buildForm(): void {
    this.form = this.fb.group({
      dataMembro: [this.usuario?.dataMembro ?? '', Validators.required],
    });
  }

  get selectedInstrumentos(): Set<string> {
    if (!this.usuario) return new Set();
    return new Set(this.usuario.instrumentos ?? []);
  }

  // Cópia temporária dos instrumentos durante a edição
  private _editInstrumentos = new Set<string>();

  get editInstrumentos(): Set<string> {
    return this._editInstrumentos;
  }

  enterEditMode(): void {
    this._editInstrumentos = new Set(this.usuario?.instrumentos ?? []);
    this.editAvatar = this.usuario?.avatar ?? null;
    this.form.patchValue({ dataMembro: this.usuario?.dataMembro ?? '' });
    this.saveSuccess = false;
    this.saveError = '';
    this.avatarError = '';
    this.noInstrumentoError = false;
    this.editMode = true;
  }

  cancelEdit(): void {
    this.editMode = false;
    this.editAvatar = null;
    this.avatarError = '';
  }

  async onProfileAvatarSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.avatarError = '';
    try {
      this.editAvatar = await this.avatarService.fromFile(file);
    } catch (error) {
      this.avatarError = error instanceof Error ? error.message : 'Não foi possível processar a imagem.';
    }
  }

  removeProfileAvatar(): void {
    this.editAvatar = null;
    this.avatarError = '';
  }

  toggleInstrumento(inst: string): void {
    if (this._editInstrumentos.has(inst)) {
      this._editInstrumentos.delete(inst);
    } else {
      this._editInstrumentos.add(inst);
    }
    if (this._editInstrumentos.size > 0) this.noInstrumentoError = false;
  }

  saveEdit(): void {
    this.noInstrumentoError = this._editInstrumentos.size === 0;
    if (this.form.invalid || this.noInstrumentoError) {
      this.form.markAllAsTouched();
      return;
    }
    this.isSaving = true;
    this.saveError = '';
    this.api.updatePerfilEditavel({
      instrumentos: Array.from(this._editInstrumentos),
      dataMembro: this.form.value.dataMembro,
      avatar: this.editAvatar,
    }).subscribe(res => {
      this.isSaving = false;
      this.usuario = res.data;
      this.authService.updateUsuarioCache(res.data);
      this.editMode = false;
      this.editAvatar = null;
      this.saveSuccess = true;
      setTimeout(() => (this.saveSuccess = false), 3000);
    }, error => {
      this.isSaving = false;
      this.saveError = error?.error?.mensagem ?? 'Não foi possível salvar as alterações.';
    });
  }

  formatDataMembro(iso: string | undefined): string {
    if (!iso) return '—';
    const [year, month] = iso.split('-').map(Number);
    const meses = [
      'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
      'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
    ];
    return `${meses[month - 1]} ${year}`;
  }

  openChangePassword(): void {
    this.pwForm.reset();
    this.pwErrorMessage = '';
    this.pwSuccess = false;
    this.showPwAtual = false;
    this.showPwNova = false;
    this.showChangePassword = true;
  }

  closeChangePassword(): void {
    this.showChangePassword = false;
  }

  submitChangePassword(): void {
    if (this.pwForm.invalid) {
      this.pwForm.markAllAsTouched();
      return;
    }
    this.isSavingPw = true;
    this.pwErrorMessage = '';
    this.authService.changePassword(this.pwForm.value).subscribe({
      next: () => {
        this.isSavingPw = false;
        this.pwSuccess = true;
        this.pwForm.reset();
        setTimeout(() => {
          this.pwSuccess = false;
          this.showChangePassword = false;
        }, 2500);
      },
      error: (err: any) => {
        this.isSavingPw = false;
        this.pwErrorMessage = err?.error?.mensagem ?? 'Erro ao alterar senha. Tente novamente.';
      },
    });
  }
}

