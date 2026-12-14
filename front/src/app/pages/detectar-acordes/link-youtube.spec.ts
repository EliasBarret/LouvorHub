import { ehLinkYoutube, idDoYoutube, linkDoVideo } from './link-youtube';
import { quando, tituloDaAnalise } from './detectar-acordes.component';

describe('idDoYoutube', () => {
  it('reconhece os formatos de link do YouTube', () => {
    for (const link of [
      'https://www.youtube.com/watch?v=jNQXAC9IVRw',
      'youtube.com/watch?v=jNQXAC9IVRw&t=30s',
      'https://youtu.be/jNQXAC9IVRw?si=abc',
      'https://m.youtube.com/shorts/jNQXAC9IVRw',
      'https://www.youtube.com/live/jNQXAC9IVRw',
      'https://music.youtube.com/watch?v=jNQXAC9IVRw',
      '  https://www.youtube.com/embed/jNQXAC9IVRw  ',
    ]) {
      expect(idDoYoutube(link)).withContext(link).toBe('jNQXAC9IVRw');
    }
  });

  it('recusa outros sites, ids inválidos e texto solto', () => {
    for (const link of [
      '',
      'jNQXAC9IVRw',
      'https://vimeo.com/123',
      'https://youtube.com.evil.com/watch?v=jNQXAC9IVRw',
      'https://www.youtube.com/watch?v=curto',
      'https://www.youtube.com/playlist?list=PL123',
      'javascript:alert(1)',
    ]) {
      expect(ehLinkYoutube(link)).withContext(link).toBeFalse();
    }
  });

  it('monta o link canônico', () => {
    expect(linkDoVideo('jNQXAC9IVRw')).toBe('https://www.youtube.com/watch?v=jNQXAC9IVRw');
  });
});

describe('textos da lista', () => {
  const agora = new Date(2026, 11, 14, 15, 0);

  it('quando: hoje, ontem, data curta e ano quando for outro', () => {
    expect(quando(new Date(2026, 11, 14, 0, 5).toISOString(), agora)).toBe('Hoje');
    expect(quando(new Date(2026, 11, 13, 23, 59).toISOString(), agora)).toBe('Ontem');
    expect(quando(new Date(2026, 10, 2, 10, 0).toISOString(), agora)).toBe('2 nov');
    expect(quando(new Date(2025, 11, 20, 10, 0).toISOString(), agora)).toBe('20 dez 2025');
  });

  it('título padrão quando a análise não tem título', () => {
    expect(tituloDaAnalise({ titulo: null, origem: 'youtube' })).toBe('Vídeo do YouTube');
    expect(tituloDaAnalise({ titulo: '  ', origem: 'upload' })).toBe('Áudio enviado');
    expect(tituloDaAnalise({ titulo: 'Bondade de Deus', origem: 'youtube' })).toBe('Bondade de Deus');
  });
});
