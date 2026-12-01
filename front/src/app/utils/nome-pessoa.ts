/** Iniciais do avatar: primeira letra do primeiro e do último nome (mesma regra do UsuarioService). */
export function iniciaisDoNome(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return '';
  const letras = [partes[0], partes.length > 1 ? partes[partes.length - 1] : '']
    .map(parte => [...parte][0] ?? '')
    .join('');
  return letras.toLocaleUpperCase('pt-BR');
}

export function primeiroNomeDe(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? '';
}
