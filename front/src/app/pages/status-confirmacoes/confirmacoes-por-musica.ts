import { ConfirmacaoPorMusico, Musica, StatusConfirmacao, VisaoGeralConfirmacoes } from '../../models';
import { iniciaisDoNome, primeiroNomeDe } from '../../utils/nome-pessoa';

export interface ConfirmacaoDaMusica {
  usuarioId: number;
  nome: string;
  primeiroNome: string;
  iniciais: string;
  instrumento: string;
  status: StatusConfirmacao;
  /** Não poderá participar da escala: não conta como pendência. */
  recusou: boolean;
}

/** Visão por música: quais músicos conhecem, não conhecem ou ainda não responderam. */
export interface ConfirmacaoDeMusica {
  musicaId: number;
  musicaTitulo: string;
  musicaTom: string;
  confirmacoes: ConfirmacaoDaMusica[];
  totalConhece: number;
  totalNaoConhece: number;
  totalPendente: number;
  totalRecusaram: number;
  risco: 'ok' | 'atencao' | 'critico';
  /** Todos os escalados na música recusaram a presença. */
  semEquipe: boolean;
}

/** Quem recusou a presença só conta como recusa quando a escala pede confirmação. */
export function recusouPresenca(visaoGeral: VisaoGeralConfirmacoes, porMusico: ConfirmacaoPorMusico): boolean {
  return !!visaoGeral.pedirConfirmacao && porMusico.statusPresenca === 'recusado';
}

function formatarTom(musica: Musica): string {
  const feminino = musica.tomFeminino?.trim();
  const masculino = musica.tom?.trim();
  if (feminino && masculino) return `👩‍🎤 ${feminino} · 👨‍🎤 ${masculino}`;
  if (feminino) return `👩‍🎤 ${feminino}`;
  if (masculino) return `👨‍🎤 ${masculino}`;
  return '—';
}

/**
 * Agrupa as confirmações por música e calcula o risco de cada uma. Quem recusou a presença aparece
 * na lista, mas não pesa em conhece/não conhece/pendente nem no risco.
 */
export function montarConfirmacoesPorMusica(
  visaoGeral: VisaoGeralConfirmacoes,
  ordemDasMusicas: readonly { id: number }[] = [],
): ConfirmacaoDeMusica[] {
  const porId = new Map<number, ConfirmacaoDeMusica>();

  for (const porMusico of visaoGeral.porMusico) {
    const recusou = recusouPresenca(visaoGeral, porMusico);
    const { usuario } = porMusico;
    for (const item of porMusico.musicasComConfirmacao) {
      let entrada = porId.get(item.musica.id);
      if (!entrada) {
        entrada = {
          musicaId: item.musica.id,
          musicaTitulo: item.musica.titulo,
          musicaTom: formatarTom(item.musica),
          confirmacoes: [],
          totalConhece: 0,
          totalNaoConhece: 0,
          totalPendente: 0,
          totalRecusaram: 0,
          risco: 'ok',
          semEquipe: false,
        };
        porId.set(item.musica.id, entrada);
      }
      entrada.confirmacoes.push({
        usuarioId: usuario.id,
        nome: usuario.nome,
        primeiroNome: primeiroNomeDe(usuario.nome),
        iniciais: iniciaisDoNome(usuario.nome),
        instrumento: item.instrumento,
        status: item.confirmacao,
        recusou,
      });
      if (recusou) entrada.totalRecusaram++;
      else if (item.confirmacao === 'conhece') entrada.totalConhece++;
      else if (item.confirmacao === 'nao_conhece') entrada.totalNaoConhece++;
      else entrada.totalPendente++;
    }
  }

  porId.forEach(entrada => {
    if (entrada.totalNaoConhece > 0) entrada.risco = 'critico';
    else if (entrada.totalPendente > 0) entrada.risco = 'atencao';
    entrada.semEquipe = entrada.totalRecusaram > 0 && entrada.totalRecusaram === entrada.confirmacoes.length;
  });

  const ordenadas = ordemDasMusicas.flatMap(musica => porId.get(musica.id) ?? []);
  return ordenadas.length > 0 ? ordenadas : Array.from(porId.values());
}
