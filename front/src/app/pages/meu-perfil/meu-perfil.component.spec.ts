import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { Perfil, Usuario } from '../../models';
import { AuthService } from '../../services/auth.service';
import { AvatarService } from '../../services/avatar.service';
import { MockApiService } from '../../services/mock-api.service';
import { UsuarioService } from '../../services/usuario.service';
import { IndisponibilidadesCardComponent } from './indisponibilidades-card/indisponibilidades-card.component';
import { MeuPerfilComponent } from './meu-perfil.component';
import { PushNotificationCardComponent } from './push-notification-card/push-notification-card.component';

@Component({ selector: 'app-indisponibilidades-card', template: '' })
class IndisponibilidadesCardFalso {}

@Component({ selector: 'app-push-notification-card', template: '' })
class PushNotificationCardFalso {}

describe('MeuPerfilComponent - indisponibilidades', () => {
  const montar = (perfil: Perfil) => {
    const usuario: Usuario = {
      id: 1, nome: 'Ana Souza', primeiroNome: 'Ana', email: 'ana@example.com', iniciais: 'AS',
      funcao: 'Vocalista', ministerio: 'Louvor', avatar: null, perfil, instrumentos: [], dataMembro: '2022-03-10',
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: MockApiService, useValue: { getUsuarioLogado: () => of({ data: usuario }) } },
        { provide: AuthService, useValue: { getUsuarioLogado: () => usuario } },
        { provide: UsuarioService, useValue: { getPerfilStats: () => of({ cultosParticipados: 0, musicasConfirmadas: 0, repertorios: 0 }) } },
        { provide: AvatarService, useValue: {} },
      ],
    }).overrideComponent(MeuPerfilComponent, {
      remove: { imports: [IndisponibilidadesCardComponent, PushNotificationCardComponent] },
      add: { imports: [IndisponibilidadesCardFalso, PushNotificationCardFalso] },
    });
    const fixture = TestBed.createComponent(MeuPerfilComponent);
    fixture.detectChanges();
    return fixture;
  };

  const cartao = (fixture: ReturnType<typeof montar>): Element | null =>
    (fixture.nativeElement as HTMLElement).querySelector('app-indisponibilidades-card');

  it('mostra o cartão para quem pode ser escalado e o esconde enquanto o perfil é editado', () => {
    const fixture = montar('Ministro');
    expect(cartao(fixture)).not.toBeNull();

    fixture.componentInstance.enterEditMode();
    fixture.detectChanges();
    expect(cartao(fixture)).toBeNull();

    fixture.componentInstance.cancelEdit();
    fixture.detectChanges();
    expect(cartao(fixture)).not.toBeNull();
  });

  it('não mostra o cartão para sonoplastas, que só têm leitura', () => {
    expect(cartao(montar('Sonoplasta'))).toBeNull();
  });
});
