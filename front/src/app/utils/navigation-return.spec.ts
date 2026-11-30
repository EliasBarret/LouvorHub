import { TestBed } from '@angular/core/testing';
import { Navigation, NavigationExtras, provideRouter, Router } from '@angular/router';
import { getNavigationReturnUrl, getPreviousNavigationUrl } from './navigation-return';

describe('navigation return helpers', () => {
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    router = TestBed.inject(Router);
  });

  function createNavigation(
    url: string,
    previousNavigation: Navigation | null = null,
    extras: NavigationExtras = {},
  ): Navigation {
    const urlTree = router.parseUrl(url);
    return {
      id: 1,
      initialUrl: urlTree,
      extractedUrl: urlTree,
      finalUrl: urlTree,
      trigger: 'imperative',
      extras,
      previousNavigation,
    };
  }

  function setCurrentNavigation(navigation: Navigation | null): void {
    spyOn(router, 'getCurrentNavigation').and.returnValue(navigation);
  }

  it('uses the previous in-app route when available', () => {
    const previous = createNavigation('/calendario');
    setCurrentNavigation(createNavigation('/repertorios/7', previous));

    expect(getPreviousNavigationUrl(router)).toBe('/calendario');
  });

  it('prefers an explicitly preserved return route over an intermediate screen', () => {
    const previous = createNavigation('/repertorios/7');
    setCurrentNavigation(createNavigation('/musicas/3/editar', previous, {
      state: { returnUrl: '/escalacoes' },
    }));

    expect(getNavigationReturnUrl(router, '/repertorios')).toBe('/escalacoes');
  });

  it('ignores external return destinations and uses the safe fallback without history', () => {
    setCurrentNavigation(createNavigation('/musicas/nova', null, {
      state: { returnUrl: 'https://example.com' },
    }));

    expect(getNavigationReturnUrl(router, '/repertorios')).toBe('/repertorios');
  });
});
