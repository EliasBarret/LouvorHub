import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';
import { PwaInstallService } from './services/pwa-install.service';
import { PwaUpdateService } from './services/pwa-update.service';

describe('AppComponent em celulares', () => {
  const emModoApp = signal(true);
  let orientacaoOriginal: PropertyDescriptor | undefined;
  let viewportContentOriginal: string | null;
  let larguraTela: jasmine.Spy;

  function definirOrientacao(orientacao: number): void {
    Object.defineProperty(window, 'orientation', { configurable: true, value: orientacao });
    window.dispatchEvent(new Event('orientationchange'));
  }

  beforeEach(() => {
    orientacaoOriginal = Object.getOwnPropertyDescriptor(window, 'orientation');
    viewportContentOriginal = document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? null;
    definirOrientacao(0);
    larguraTela = spyOnProperty(screen, 'width', 'get').and.returnValue(390);
    spyOnProperty(screen, 'height', 'get').and.returnValue(844);
    emModoApp.set(true);
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        { provide: PwaInstallService, useValue: { plataforma: 'ios', emModoApp } },
        { provide: PwaUpdateService, useValue: { atualizacaoDisponivel: signal(false) } },
      ],
    });
  });

  afterEach(() => {
    const viewport = document.querySelector('meta[name="viewport"]');
    if (viewportContentOriginal === null) {
      viewport?.remove();
    } else {
      viewport?.setAttribute('content', viewportContentOriginal);
    }
    if (orientacaoOriginal) {
      Object.defineProperty(window, 'orientation', orientacaoOriginal);
    } else {
      Reflect.deleteProperty(window, 'orientation');
    }
  });

  it('pede orientação vertical sem destruir o conteúdo ao girar o app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const shell = fixture.nativeElement.querySelector('.app-shell') as HTMLElement;
    expect(shell.hasAttribute('inert')).toBeFalse();
    expect(fixture.nativeElement.querySelector('.orientacao-aviso')).toBeNull();

    definirOrientacao(-90);
    fixture.detectChanges();
    expect(shell.hasAttribute('inert')).toBeTrue();
    expect(fixture.nativeElement.querySelector('.orientacao-aviso')?.textContent).toContain('posição vertical');

    definirOrientacao(0);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.app-shell')).toBe(shell);
    expect(shell.hasAttribute('inert')).toBeFalse();
    expect(fixture.nativeElement.querySelector('.orientacao-aviso')).toBeNull();
  });

  it('não bloqueia a orientação nem o gesto de zoom no navegador', () => {
    emModoApp.set(false);
    definirOrientacao(90);
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const gesto = new Event('gesturestart', { cancelable: true });
    document.dispatchEvent(gesto);
    expect(gesto.defaultPrevented).toBeFalse();
    expect(fixture.nativeElement.querySelector('.orientacao-aviso')).toBeNull();
    expect(fixture.nativeElement.querySelector('.app-shell--mobile')).toBeNull();
  });

  it('impede o gesto de zoom apenas no app instalado', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    expect(document.querySelector('meta[name="viewport"]')?.getAttribute('content')).toContain('maximum-scale=1');
    const gesto = new Event('gesturestart', { cancelable: true });
    document.dispatchEvent(gesto);
    expect(gesto.defaultPrevented).toBeTrue();
  });

  it('mantém o comportamento normal em telas maiores', () => {
    larguraTela.and.returnValue(768);
    definirOrientacao(90);
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const gesto = new Event('gesturestart', { cancelable: true });
    document.dispatchEvent(gesto);
    expect(gesto.defaultPrevented).toBeFalse();
    expect(document.querySelector('meta[name="viewport"]')?.getAttribute('content')).not.toContain('user-scalable=no');
    expect(fixture.nativeElement.querySelector('.orientacao-aviso')).toBeNull();
  });

  it('evita zoom ao focar campos em telas móveis sem bloquear gestos no navegador', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const shell = fixture.nativeElement.querySelector('.app-shell') as HTMLElement;
    const campo = document.createElement('input');
    const seletor = document.createElement('select');
    shell.appendChild(campo);
    shell.appendChild(seletor);
    document.body.appendChild(fixture.nativeElement);

    expect(getComputedStyle(campo).fontSize).toBe('16px');
    expect(getComputedStyle(seletor).fontSize).toBe('16px');
    expect(getComputedStyle(campo).touchAction).toBe('pan-x pan-y');
    expect(getComputedStyle(document.documentElement).overscrollBehaviorY).toBe('none');

    emModoApp.set(false);
    fixture.detectChanges();
    expect(getComputedStyle(campo).fontSize).toBe('16px');
    expect(getComputedStyle(seletor).fontSize).toBe('16px');
    expect(getComputedStyle(campo).touchAction).toBe('auto');
    expect(getComputedStyle(document.documentElement).overscrollBehaviorY).toBe('auto');
    fixture.nativeElement.remove();
  });
});
