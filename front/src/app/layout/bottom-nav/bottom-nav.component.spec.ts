import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Perfil } from '../../models';
import { AuthService } from '../../services/auth.service';
import { BottomNavComponent } from './bottom-nav.component';

describe('BottomNavComponent', () => {
  let perfil: Perfil;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [BottomNavComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { getUsuarioLogado: () => ({ perfil }) } },
      ],
    });
  });

  for (const permitido of ['ADM', 'Pastor', 'Ministro'] as Perfil[]) {
    it(`oferece Músicas para ${permitido}`, () => {
      perfil = permitido;
      const fixture = TestBed.createComponent(BottomNavComponent);
      fixture.detectChanges();
      const links = Array.from(fixture.nativeElement.querySelectorAll('a')) as HTMLAnchorElement[];
      expect(links.map(link => link.getAttribute('href'))).toEqual([
        '/inicio', '/calendario', '/escalacoes', '/repertorios', '/musicas',
      ]);
    });
  }

  for (const limitado of ['Musico', 'Cantor'] as Perfil[]) {
    it(`oferece Meu perfil em vez de Músicas para ${limitado}`, () => {
      perfil = limitado;
      const fixture = TestBed.createComponent(BottomNavComponent);
      fixture.detectChanges();
      const links = Array.from(fixture.nativeElement.querySelectorAll('a')) as HTMLAnchorElement[];
      expect(links.length).toBe(5);
      expect(links[4].getAttribute('href')).toBe('/meu-perfil');
      expect(links.some(link => link.getAttribute('href') === '/musicas')).toBeFalse();
    });
  }

  it('mantém Repertório ativo nos detalhes', async () => {
    perfil = 'Musico';
    TestBed.inject(Router).resetConfig([{ path: 'repertorios/:id', component: BottomNavComponent }]);
    const fixture = TestBed.createComponent(BottomNavComponent);
    await TestBed.inject(Router).navigateByUrl('/repertorios/42');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('a[href="/repertorios"]') as HTMLAnchorElement;
    expect(link.classList.contains('active')).toBeTrue();
    expect(link.getAttribute('aria-current')).toBe('page');
  });
});
