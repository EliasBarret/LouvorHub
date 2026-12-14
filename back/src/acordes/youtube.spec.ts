import { extrairYoutubeId, linkYoutube } from './youtube';

describe('extrairYoutubeId', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s&list=PL123', 'dQw4w9WgXcQ'],
    ['https://m.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://music.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ?si=abc', 'dQw4w9WgXcQ'],
    ['youtu.be/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/shorts/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/live/dQw4w9WgXcQ?feature=share', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['  https://youtu.be/a-b_c1234XY  ', 'a-b_c1234XY'],
  ])('%s → %s', (link, id) => {
    expect(extrairYoutubeId(link)).toBe(id);
  });

  it.each([
    '',
    'não é um link',
    'https://vimeo.com/123456789',
    'https://www.youtube.com.evil.com/watch?v=dQw4w9WgXcQ',
    'https://www.youtube.com/watch?v=curto',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ/../x',
    'https://www.youtube.com/playlist?list=PL123',
    'https://www.youtube.com/@canal',
    'javascript:alert(1)',
  ])('recusa %p', (link) => {
    expect(extrairYoutubeId(link)).toBeNull();
  });
});

describe('linkYoutube', () => {
  it('monta o link canônico do vídeo', () => {
    expect(linkYoutube('dQw4w9WgXcQ')).toBe(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    );
  });
});
