export const TIMEOUT_MS = 4000;

/** GET JSON com timeout; qualquer falha vira exceção (o filtro trata como "oculta"). */
export async function obterJson<T>(
  url: string,
  timeoutMs = TIMEOUT_MS,
): Promise<T> {
  const resposta = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { Accept: 'application/json' },
  });
  if (!resposta.ok)
    throw new Error(`HTTP ${resposta.status} em ${new URL(url).host}`);
  return (await resposta.json()) as T;
}

/** Executa `fn` em paralelo, no máximo `limite` por vez, preservando a ordem. */
export async function mapearComLimite<T, R>(
  itens: T[],
  limite: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const resultados = new Array<R>(itens.length);
  let proximo = 0;
  const trabalhador = async () => {
    while (proximo < itens.length) {
      const indice = proximo++;
      resultados[indice] = await fn(itens[indice]);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limite, itens.length) }, trabalhador),
  );
  return resultados;
}
