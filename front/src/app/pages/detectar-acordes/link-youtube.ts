const ID_YOUTUBE = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'www.youtu.be']);

/** Mesma regra do back (acordes/youtube.ts): watch, youtu.be, shorts, live e embed. */
export function idDoYoutube(link: string): string | null {
  const texto = link.trim();
  if (!texto) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(texto) ? texto : `https://${texto}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (!HOSTS.has(host)) return null;
  let id: string | null = null;
  if (host.endsWith('youtu.be')) {
    id = url.pathname.split('/')[1] ?? null;
  } else if (url.pathname === '/watch') {
    id = url.searchParams.get('v');
  } else {
    const [, tipo, valor] = url.pathname.split('/');
    if (['shorts', 'live', 'embed', 'v'].includes(tipo)) id = valor ?? null;
  }
  return id && ID_YOUTUBE.test(id) ? id : null;
}

export function ehLinkYoutube(link: string): boolean {
  return idDoYoutube(link) !== null;
}

export function linkDoVideo(youtubeId: string): string {
  return `https://www.youtube.com/watch?v=${youtubeId}`;
}

export function miniaturaDoVideo(youtubeId: string): string {
  return `https://i.ytimg.com/vi/${youtubeId}/mqdefault.jpg`;
}
