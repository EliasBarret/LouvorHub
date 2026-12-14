const ID_YOUTUBE = /^[A-Za-z0-9_-]{11}$/;
const HOSTS_YOUTUBE = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
]);

/**
 * Extrai o id de 11 caracteres de um link do YouTube (watch, youtu.be, shorts, live, embed).
 * Devolve null para qualquer outra coisa: o id é o que vai para o worker, nunca a URL do usuário.
 */
export function extrairYoutubeId(link: string): string | null {
  const texto = link.trim();
  if (!texto) return null;

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(texto) ? texto : `https://${texto}`);
  } catch {
    return null;
  }
  if (!HOSTS_YOUTUBE.has(url.hostname.toLowerCase())) return null;

  let id: string | null = null;
  if (url.hostname.toLowerCase().endsWith('youtu.be')) {
    id = url.pathname.split('/')[1] ?? null;
  } else if (url.pathname === '/watch') {
    id = url.searchParams.get('v');
  } else {
    const [, tipo, valor] = url.pathname.split('/');
    if (['shorts', 'live', 'embed', 'v'].includes(tipo)) id = valor ?? null;
  }
  return id && ID_YOUTUBE.test(id) ? id : null;
}

export function linkYoutube(youtubeId: string): string {
  return `https://www.youtube.com/watch?v=${youtubeId}`;
}
