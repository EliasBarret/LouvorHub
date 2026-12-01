import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { EMPTY, of, throwError } from 'rxjs';
import { MockApiService } from '../../services/mock-api.service';
import { HomeComponent } from './home.component';
import { routes } from '../../app.routes';

describe('HomeComponent - minhas escalações', () => {
  let api: jasmine.SpyObj<MockApiService>;
  let route: { snapshot: { data: Record<string, unknown> } };

  beforeEach(() => {
    api = jasmine.createSpyObj('MockApiService', ['getUsuarioLogado', 'getStats', 'getEscalacoes']);
    route = { snapshot: { data: { somenteEscalacoes: true } } };
    TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: route },
        { provide: MockApiService, useValue: api },
      ],
    });
  });

  it('disponibiliza a tela de todas as escalações a partir do início', () => {
    route.snapshot.data['somenteEscalacoes'] = false;
    api.getUsuarioLogado.and.returnValue(EMPTY);
    api.getStats.and.returnValue(EMPTY);
    api.getEscalacoes.and.returnValue(of({ data: [], sucesso: true, mensagem: '', timestamp: '' }));

    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('a.ver-todas').getAttribute('href')).toBe('/escalacoes');
    const layout = routes.find(routeConfig => routeConfig.path === '');
    expect(layout?.children?.some(routeConfig =>
      routeConfig.path === 'escalacoes' && routeConfig.component === HomeComponent,
    )).toBeTrue();
  });

  it('mostra as próximas escalações sem carregar os dados do início', () => {
    api.getEscalacoes.and.returnValue(of({
      data: [{ id: 1, repertorioId: 7, mes: 'DEZ', dia: 2, titulo: 'Culto', totalMusicas: 1, totalParticipacoes: 1, horario: '19:00' }],
      sucesso: true, mensagem: '', timestamp: '',
    }));
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Culto');
    expect(fixture.nativeElement.querySelector('a.escalacao-card').getAttribute('href')).toBe('/repertorios/7');
    expect(api.getStats).not.toHaveBeenCalled();
    expect(api.getUsuarioLogado).not.toHaveBeenCalled();
  });

  it('mostra o selo de presença somente nas escalas que pedem confirmação', () => {
    const base = { mes: 'DEZ', dia: 6, titulo: 'Culto', totalMusicas: 2, totalParticipacoes: 2, horario: '18:00' };
    api.getEscalacoes.and.returnValue(of({
      data: [
        { ...base, id: 1, repertorioId: 1, pedirConfirmacao: true, statusPresenca: 'pendente' },
        { ...base, id: 2, repertorioId: 2, pedirConfirmacao: true, statusPresenca: 'confirmado' },
        { ...base, id: 3, repertorioId: 3, pedirConfirmacao: true, statusPresenca: 'recusado' },
        { ...base, id: 4, repertorioId: 4, pedirConfirmacao: false, statusPresenca: 'pendente' },
        { ...base, id: 5, repertorioId: 5 },
      ],
      sucesso: true, mensagem: '', timestamp: '',
    }));
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();

    const cards: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('a.escalacao-card'));
    const rotulo = (card: HTMLElement) => {
      const selo = card.querySelector('.presenca-selo');
      const icone = selo?.querySelector('.material-icons-outlined')?.textContent ?? '';
      return selo ? selo.textContent?.replace(icone, '').trim() : null;
    };
    expect(cards.map(rotulo)).toEqual(['Confirmar presença', 'Presença confirmada', 'Não poderei', null, null]);
    expect(cards[0].querySelector('.presenca-pendente')).not.toBeNull();
    expect(cards[2].querySelector('.presenca-recusado')).not.toBeNull();
  });

  it('distingue lista vazia de erro', () => {
    api.getEscalacoes.and.returnValue(of({ data: [], sucesso: true, mensagem: '', timestamp: '' }));
    const vazio = TestBed.createComponent(HomeComponent);
    vazio.detectChanges();
    expect(vazio.nativeElement.textContent).toContain('Você não tem próximas escalações.');

    api.getEscalacoes.and.returnValue(throwError(() => new Error('falha')));
    const erro = TestBed.createComponent(HomeComponent);
    erro.detectChanges();
    expect(erro.nativeElement.querySelector('[role="alert"]').textContent).toContain('Não foi possível');
  });
});
