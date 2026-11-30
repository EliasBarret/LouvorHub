import { Injectable, signal, effect } from '@angular/core';

export type Theme = 'light' | 'dark';

/** Cor da barra de status do celular no app instalado (mesma cor da topbar em cada tema). */
const THEME_COLOR: Record<Theme, string> = { light: '#FFFFFF', dark: '#191715' };

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly STORAGE_KEY = 'louvorhub-theme';

  theme = signal<Theme>(this.loadTheme());

  constructor() {
    effect(() => {
      const t = this.theme();
      document.documentElement.setAttribute('data-theme', t);
      localStorage.setItem(this.STORAGE_KEY, t);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[t]);
    });
  }

  toggle(): void {
    this.theme.set(this.theme() === 'light' ? 'dark' : 'light');
  }

  isDark(): boolean {
    return this.theme() === 'dark';
  }

  private loadTheme(): Theme {
    const stored = localStorage.getItem(this.STORAGE_KEY) as Theme | null;
    if (stored === 'dark' || stored === 'light') return stored;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
}
