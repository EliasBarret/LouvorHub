import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PerfilMembro, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DisponibilidadeService } from '../indisponibilidades/disponibilidade.service';
import { DisponibilidadeMembro } from '../indisponibilidades/disponibilidade';
import { menosMeses } from '../musicas/uso-musicas';
import {
  getHojeDataCulto,
  isoDataCulto,
  parseDataIso,
} from '../common/utils/data-culto';
import { funcaoDoInstrumento, funcoesDoMembro } from '../common/utils/funcoes';
import {
  ConfigGeracaoDto,
  GerarEscalaDto,
  GerarMesDto,
  SalvarPreferenciaDto,
} from './dto/gerar-escala.dto';
import {
  MembroCandidato,
  MusicaCandidata,
  ParametrosGeracao,
  SugestaoMembro,
  SugestaoMusica,
  ORDEM_MOMENTOS,
  sugerirEquipe,
  sugerirMusicas,
} from './geracao';

type Usuario = { id: number; perfil: PerfilMembro };

const MESES_DE_HISTORICO = 24;
const MESES_JA_AGENDADOS = 4;
const MESES_DE_RESPOSTAS = 12;
/** Com menos escalas do culto que isso, o histórico é pouco para sugerir com confiança. */
const MINIMO_DE_ESCALAS = 4;
const MAXIMO_POR_FUNCAO = 10;
const MAXIMO_DE_VAGAS = 30;
const MAXIMO_POR_MOMENTO = 8;
const MAXIMO_DE_MUSICAS = 20;

const VAGAS_PADRAO: Record<string, number> = {
  Vocal: 2,
  Violão: 1,
  Teclado: 1,
  Baixo: 1,
  Bateria: 1,
};
const MOMENTOS_PADRAO: Record<string, number> = {
  Abertura: 1,
  Adorações: 3,
  Apelo: 1,
};

export interface SugestaoEscala {
  musicas: SugestaoMusica[];
  equipe: SugestaoMembro[];
  avisos: string[];
  /** Menos de 4 escalas do culto: vale sugerir "Copiar escala anterior". */
  poucoHistorico: boolean;
  parametros: ParametrosGeracao;
}

export interface SugestaoDoMes {
  escalas: {
    data: string;
    passada?: boolean;
    jaExiste?: { id: number; nome: string };
    sugestao?: SugestaoEscala;
  }[];
}

interface Contexto {
  igrejaId: number;
  tipoCultoNome: string | null;
  membros: { usuarioId: number; nome: string; funcoes: string[] }[];
  musicas: {
    musicaId: number;
    titulo: string;
    artista: string;
    tom: string;
    tipos: string[];
  }[];
  usoMusicas: Map<number, string[]>;
  fracaoConhece: Map<number, number>;
  base: Base | null;
  escalasDoCulto: number;
}

interface Base {
  repertorioId: number;
  nome: string;
  dataCulto: string;
  usuarios: Set<number>;
  vagas: Record<string, number>;
  momentos: Record<string, number>;
}

@Injectable()
export class GeracaoEscalaService {
  constructor(
    private prisma: PrismaService,
    private disponibilidade: DisponibilidadeService,
  ) {}

  /** O que a tela de parâmetros precisa: funções existentes, valores padrão e o que já foi salvo. */
  async getParametros(
    usuario: Usuario,
    igrejaId: number,
    tipoCultoId?: number,
  ) {
    await this.disponibilidade.validarAcesso(usuario, igrejaId);
    const tipo = tipoCultoId
      ? await this.carregarTipoCulto(igrejaId, tipoCultoId)
      : null;
    const [membros, base, escalasDoCulto, preferencia] = await Promise.all([
      this.carregarMembros(igrejaId),
      tipo ? this.carregarBase(igrejaId, tipo.nome, '9999-12-31') : null,
      tipo ? this.contarEscalasDoCulto(igrejaId, tipo.nome, '9999-12-31') : 0,
      tipo
        ? this.prisma.preferenciaGeracao.findUnique({
            where: { igrejaId_tipoCultoId: { igrejaId, tipoCultoId: tipo.id } },
            select: { config: true },
          })
        : null,
    ]);

    const contagem = new Map<string, number>();
    membros.forEach((m) =>
      m.funcoes.forEach((f) => contagem.set(f, (contagem.get(f) ?? 0) + 1)),
    );
    const funcoesDisponiveis = [...contagem.entries()].map(
      ([funcao, quantidade]) => ({ funcao, membros: quantidade }),
    );

    return {
      funcoesDisponiveis,
      vagasPadrao: this.vagasPadrao(base, contagem),
      momentosPadrao:
        base && Object.keys(base.momentos).length > 0
          ? base.momentos
          : MOMENTOS_PADRAO,
      baseadoEm: base
        ? {
            repertorioId: base.repertorioId,
            nome: base.nome,
            dataCulto: base.dataCulto,
          }
        : null,
      preferencia: preferencia?.config ?? null,
      escalasDoCulto,
      poucoHistorico: escalasDoCulto < MINIMO_DE_ESCALAS,
    };
  }

  /** Monta o rascunho da escala de uma data. Não grava nada. */
  async sugerir(
    usuario: Usuario,
    dto: GerarEscalaDto,
  ): Promise<SugestaoEscala> {
    await this.disponibilidade.validarAcesso(usuario, dto.igrejaId);
    const data = this.validarData(dto.data);
    const tipo = dto.tipoCultoId
      ? await this.carregarTipoCulto(dto.igrejaId, dto.tipoCultoId)
      : null;
    const contexto = await this.carregarContexto(
      dto.igrejaId,
      tipo?.nome ?? null,
      data,
      dto.excluirRepertorioId,
    );
    return this.gerarParaData(contexto, dto, data, {
      penalizar: dto.penalizar,
      excluirRepertorioId: dto.excluirRepertorioId,
    });
  }

  /**
   * Sugere todas as ocorrências do culto no mês, em ordem: cada data considera as já
   * sugeridas, para a equipe e as músicas se distribuírem. Datas passadas e que já têm
   * escala do mesmo culto são puladas.
   */
  async sugerirMes(usuario: Usuario, dto: GerarMesDto): Promise<SugestaoDoMes> {
    await this.disponibilidade.validarAcesso(usuario, dto.igrejaId);
    const tipo = await this.carregarTipoCulto(dto.igrejaId, dto.tipoCultoId);
    if (tipo.diasSemana.length === 0) {
      throw new BadRequestException(
        'Cadastre os dias da semana deste culto em Tipos de Culto.',
      );
    }
    const datas = this.datasDoMes(tipo.diasSemana, dto.mes);
    if (datas.length === 0) return { escalas: [] };

    const hoje = isoDataCulto(getHojeDataCulto());
    const existentes = await this.prisma.repertorio.findMany({
      where: {
        igrejaId: dto.igrejaId,
        tipoCulto: tipo.nome,
        status: { not: 'reprovado' },
        dataCulto: {
          in: datas.map((data) => new Date(`${data}T00:00:00.000Z`)),
        },
      },
      select: { id: true, nome: true, dataCulto: true },
    });
    const existentePorData = new Map(
      existentes.map((e) => [isoDataCulto(e.dataCulto), e]),
    );

    const contexto = await this.carregarContexto(
      dto.igrejaId,
      tipo.nome,
      datas[0],
    );
    const escalasVirtuais = new Map<
      number,
      { total: number; ultima: string }
    >();
    const escalas: SugestaoDoMes['escalas'] = [];

    for (const data of datas) {
      if (data < hoje) {
        escalas.push({ data, passada: true });
        continue;
      }
      const existente = existentePorData.get(data);
      if (existente) {
        escalas.push({
          data,
          jaExiste: { id: existente.id, nome: existente.nome },
        });
        continue;
      }
      const sugestao = await this.gerarParaData(contexto, dto, data, {
        escalasVirtuais,
      });
      escalas.push({ data, sugestao });

      // As próximas datas enxergam esta como já escalada.
      for (const musica of sugestao.musicas) {
        const datasDeUso = contexto.usoMusicas.get(musica.musicaId) ?? [];
        contexto.usoMusicas.set(musica.musicaId, [...datasDeUso, data]);
      }
      for (const membro of sugestao.equipe) {
        const atual = escalasVirtuais.get(membro.usuarioId);
        escalasVirtuais.set(membro.usuarioId, {
          total: (atual?.total ?? 0) + 1,
          ultima: data,
        });
      }
    }
    return { escalas };
  }

  async obterPreferencia(
    usuario: Usuario,
    igrejaId: number,
    tipoCultoId: number,
  ) {
    await this.disponibilidade.validarAcesso(usuario, igrejaId);
    const preferencia = await this.prisma.preferenciaGeracao.findUnique({
      where: { igrejaId_tipoCultoId: { igrejaId, tipoCultoId } },
      select: { config: true },
    });
    return preferencia?.config ?? null;
  }

  /** Salva os parâmetros como padrão do culto nesta igreja. */
  async salvarPreferencia(usuario: Usuario, dto: SalvarPreferenciaDto) {
    await this.disponibilidade.validarAcesso(usuario, dto.igrejaId);
    await this.carregarTipoCulto(dto.igrejaId, dto.tipoCultoId);
    const config = this.configParaSalvar(dto);
    await this.prisma.preferenciaGeracao.upsert({
      where: {
        igrejaId_tipoCultoId: {
          igrejaId: dto.igrejaId,
          tipoCultoId: dto.tipoCultoId,
        },
      },
      create: { igrejaId: dto.igrejaId, tipoCultoId: dto.tipoCultoId, config },
      update: { config },
    });
    return config;
  }

  // ─── Geração ───────────────────────────────────────────────────────────────

  private async gerarParaData(
    contexto: Contexto,
    dto: ConfigGeracaoDto & { igrejaId: number },
    data: string,
    opcoes: {
      penalizar?: { musicaIds: number[]; usuarioIds: number[] };
      excluirRepertorioId?: number;
      escalasVirtuais?: Map<number, { total: number; ultima: string }>;
    },
  ): Promise<SugestaoEscala> {
    const parametros = this.resolverParametros(dto, data, contexto);
    const [situacao, recusas] = await Promise.all([
      this.disponibilidade.getDisponibilidade(contexto.igrejaId, data, {
        excluirRepertorioId: opcoes.excluirRepertorioId,
        meses: parametros.periodoMeses,
      }),
      this.carregarRecusas(contexto.igrejaId, data, parametros.periodoMeses),
    ]);

    const musicas: MusicaCandidata[] = contexto.musicas.map((musica) => ({
      ...musica,
      datasDeUso: contexto.usoMusicas.get(musica.musicaId) ?? [],
      fracaoConhece: contexto.fracaoConhece.get(musica.musicaId) ?? null,
    }));
    const membros = this.candidatosDeMembros(
      contexto,
      situacao,
      recusas,
      opcoes.escalasVirtuais,
    );

    const resultadoMusicas = sugerirMusicas(
      musicas,
      parametros,
      opcoes.penalizar?.musicaIds,
    );
    const resultadoEquipe = sugerirEquipe(
      membros,
      parametros,
      opcoes.penalizar?.usuarioIds,
    );
    const poucoHistorico = contexto.escalasDoCulto < MINIMO_DE_ESCALAS;
    const avisos = [...resultadoMusicas.avisos, ...resultadoEquipe.avisos];
    if (poucoHistorico) {
      avisos.unshift(
        'Há poucas escalas deste culto no histórico: a sugestão pode ficar menos precisa. Considere copiar a escala anterior.',
      );
    }

    return {
      musicas: resultadoMusicas.itens,
      equipe: resultadoEquipe.itens,
      avisos,
      poucoHistorico,
      parametros,
    };
  }

  private candidatosDeMembros(
    contexto: Contexto,
    situacao: DisponibilidadeMembro[],
    recusas: Map<number, number>,
    escalasVirtuais?: Map<number, { total: number; ultima: string }>,
  ): MembroCandidato[] {
    const porUsuario = new Map(situacao.map((s) => [s.usuarioId, s]));
    return contexto.membros.map((membro) => {
      const real = porUsuario.get(membro.usuarioId);
      const virtual = escalasVirtuais?.get(membro.usuarioId);
      const ultimaReal = real?.ultimaEscala ?? null;
      return {
        usuarioId: membro.usuarioId,
        nome: membro.nome,
        funcoes: membro.funcoes,
        indisponivel: real?.status === 'indisponivel',
        escaladoNoDia: real?.status === 'escalado_no_dia',
        escalasNoPeriodo: (real?.escalasNoPeriodo ?? 0) + (virtual?.total ?? 0),
        ultimaEscala:
          virtual && (!ultimaReal || virtual.ultima > ultimaReal)
            ? virtual.ultima
            : ultimaReal,
        recusasRecentes: recusas.get(membro.usuarioId) ?? 0,
        naEquipeBase: contexto.base?.usuarios.has(membro.usuarioId) ?? false,
      };
    });
  }

  private resolverParametros(
    dto: ConfigGeracaoDto,
    data: string,
    contexto: Contexto,
  ): ParametrosGeracao {
    const contagem = new Map<string, number>();
    contexto.membros.forEach((m) =>
      m.funcoes.forEach((f) => contagem.set(f, (contagem.get(f) ?? 0) + 1)),
    );
    const vagas = this.normalizarContagens(
      dto.vagas,
      MAXIMO_POR_FUNCAO,
      MAXIMO_DE_VAGAS,
      'vagas',
    );
    const momentos = this.normalizarContagens(
      dto.momentos,
      MAXIMO_POR_MOMENTO,
      MAXIMO_DE_MUSICAS,
      'momentos',
    );
    return {
      data,
      estrategiaEquipe: dto.estrategiaEquipe ?? 'equilibrada',
      estrategiaMusicas: dto.estrategiaMusicas ?? 'rodizio',
      vagas:
        Object.keys(vagas).length > 0
          ? vagas
          : this.vagasPadrao(contexto.base, contagem),
      momentos:
        Object.keys(momentos).length > 0
          ? momentos
          : contexto.base && Object.keys(contexto.base.momentos).length > 0
            ? contexto.base.momentos
            : MOMENTOS_PADRAO,
      evitarSemanas: dto.evitarSemanas ?? 3,
      periodoMeses: dto.periodoMeses ?? 3,
    };
  }

  /** Composição da última escala do culto; sem histórico, o básico limitado ao que a igreja tem. */
  private vagasPadrao(
    base: Base | null,
    funcoesDaIgreja: Map<string, number>,
  ): Record<string, number> {
    if (base && Object.keys(base.vagas).length > 0) return base.vagas;
    return Object.fromEntries(
      Object.entries(VAGAS_PADRAO).filter(([funcao]) =>
        funcoesDaIgreja.has(funcao),
      ),
    );
  }

  private normalizarContagens(
    valores: Record<string, number> | undefined,
    maximoPorItem: number,
    maximoTotal: number,
    rotulo: string,
  ): Record<string, number> {
    const resultado: Record<string, number> = {};
    let total = 0;
    for (const [chave, valor] of Object.entries(valores ?? {})) {
      const nome = chave.trim();
      if (
        !nome ||
        nome.length > 40 ||
        !Number.isInteger(valor) ||
        valor < 0 ||
        valor > maximoPorItem
      ) {
        throw new BadRequestException(`Valores inválidos em ${rotulo}.`);
      }
      if (valor > 0) {
        resultado[nome] = valor;
        total += valor;
      }
    }
    if (total > maximoTotal)
      throw new BadRequestException(`Há itens demais em ${rotulo}.`);
    return resultado;
  }

  private configParaSalvar(dto: ConfigGeracaoDto): Prisma.InputJsonObject {
    return {
      estrategiaEquipe: dto.estrategiaEquipe ?? 'equilibrada',
      estrategiaMusicas: dto.estrategiaMusicas ?? 'rodizio',
      vagas: this.normalizarContagens(
        dto.vagas,
        MAXIMO_POR_FUNCAO,
        MAXIMO_DE_VAGAS,
        'vagas',
      ),
      momentos: this.normalizarContagens(
        dto.momentos,
        MAXIMO_POR_MOMENTO,
        MAXIMO_DE_MUSICAS,
        'momentos',
      ),
      evitarSemanas: dto.evitarSemanas ?? 3,
      periodoMeses: dto.periodoMeses ?? 3,
    };
  }

  // ─── Carga de dados ────────────────────────────────────────────────────────

  private async carregarContexto(
    igrejaId: number,
    tipoCultoNome: string | null,
    data: string,
    excluirRepertorioId?: number,
  ): Promise<Contexto> {
    const dataRef = parseDataIso(data) as Date;
    const [membros, musicas, usoMusicas, fracaoConhece, base, escalasDoCulto] =
      await Promise.all([
        this.carregarMembros(igrejaId),
        this.prisma.musica.findMany({
          select: {
            id: true,
            titulo: true,
            artista: true,
            tom: true,
            tipos: true,
          },
        }),
        this.carregarUsoMusicas(igrejaId, dataRef, excluirRepertorioId),
        this.carregarFracaoConhece(igrejaId),
        tipoCultoNome ? this.carregarBase(igrejaId, tipoCultoNome, data) : null,
        tipoCultoNome
          ? this.contarEscalasDoCulto(igrejaId, tipoCultoNome, data)
          : 0,
      ]);
    return {
      igrejaId,
      tipoCultoNome,
      membros,
      musicas: musicas.map((m) => ({
        musicaId: m.id,
        titulo: m.titulo,
        artista: m.artista,
        tom: m.tom,
        tipos: m.tipos,
      })),
      usoMusicas,
      fracaoConhece,
      base,
      escalasDoCulto,
    };
  }

  private async carregarTipoCulto(igrejaId: number, tipoCultoId: number) {
    const tipo = await this.prisma.tipoCulto.findUnique({
      where: { id: tipoCultoId },
      select: { id: true, nome: true, diasSemana: true, igrejaId: true },
    });
    if (!tipo || (tipo.igrejaId !== null && tipo.igrejaId !== igrejaId)) {
      throw new NotFoundException('Tipo de culto não encontrado.');
    }
    return tipo;
  }

  private async carregarMembros(igrejaId: number) {
    const vinculos = await this.prisma.membroIgreja.findMany({
      where: { igrejaId },
      include: {
        usuario: {
          select: { id: true, nome: true, instrumentos: true, perfil: true },
        },
      },
    });
    return vinculos
      .filter(
        (v) =>
          v.perfil !== PerfilMembro.Sonoplasta &&
          v.usuario.perfil !== PerfilMembro.Sonoplasta,
      )
      .map((v) => ({
        usuarioId: v.usuarioId,
        nome: v.usuario.nome,
        funcoes: funcoesDoMembro(v.usuario.instrumentos, [
          v.usuario.perfil,
          v.perfil,
        ]),
      }))
      .filter((m) => m.funcoes.length > 0);
  }

  /** Datas em que cada música foi (ou será) usada pela igreja, do histórico aos já agendados. */
  private async carregarUsoMusicas(
    igrejaId: number,
    data: Date,
    excluirRepertorioId?: number,
  ) {
    const inicio = menosMeses(data, MESES_DE_HISTORICO);
    const fim = menosMeses(data, -MESES_JA_AGENDADOS);
    const registros = await this.prisma.repertorioMusica.findMany({
      where: {
        repertorio: {
          igrejaId,
          status: { not: 'reprovado' },
          dataCulto: { gte: inicio, lte: fim },
          ...(excluirRepertorioId !== undefined && {
            id: { not: excluirRepertorioId },
          }),
        },
      },
      select: { musicaId: true, repertorio: { select: { dataCulto: true } } },
    });
    const uso = new Map<number, string[]>();
    for (const { musicaId, repertorio } of registros) {
      uso.set(musicaId, [
        ...(uso.get(musicaId) ?? []),
        isoDataCulto(repertorio.dataCulto),
      ]);
    }
    return uso;
  }

  /** Fração das respostas da igreja que disseram "conheço", por música, no último ano. */
  private async carregarFracaoConhece(igrejaId: number) {
    const respostas = await this.prisma.confirmacaoMusica.findMany({
      where: {
        status: { in: ['conhece', 'nao_conhece'] },
        atualizadoEm: {
          gte: menosMeses(getHojeDataCulto(), MESES_DE_RESPOSTAS),
        },
        musicaEscalada: { escalacao: { repertorio: { igrejaId } } },
      },
      select: { musicaId: true, status: true },
    });
    const totais = new Map<number, { conhece: number; total: number }>();
    for (const { musicaId, status } of respostas) {
      const atual = totais.get(musicaId) ?? { conhece: 0, total: 0 };
      atual.total++;
      if (status === 'conhece') atual.conhece++;
      totais.set(musicaId, atual);
    }
    return new Map(
      [...totais].map(([musicaId, { conhece, total }]) => [
        musicaId,
        conhece / total,
      ]),
    );
  }

  private contarEscalasDoCulto(
    igrejaId: number,
    tipoCultoNome: string,
    data: string,
  ) {
    return this.prisma.repertorio.count({
      where: {
        igrejaId,
        tipoCulto: tipoCultoNome,
        status: { not: 'reprovado' },
        dataCulto: { lt: new Date(`${data}T00:00:00.000Z`) },
      },
    });
  }

  /** Última escala do mesmo culto antes da data: serve de modelo para equipe e estrutura. */
  private async carregarBase(
    igrejaId: number,
    tipoCultoNome: string,
    data: string,
  ): Promise<Base | null> {
    const ultima = await this.prisma.repertorio.findFirst({
      where: {
        igrejaId,
        tipoCulto: tipoCultoNome,
        status: { not: 'reprovado' },
        dataCulto: { lt: new Date(`${data}T00:00:00.000Z`) },
      },
      orderBy: { dataCulto: 'desc' },
      select: {
        id: true,
        nome: true,
        dataCulto: true,
        blocos: {
          select: { nome: true, _count: { select: { musicas: true } } },
        },
        escalacoes: {
          select: {
            usuarioId: true,
            usuario: { select: { perfil: true } },
            musicasEscaladas: { select: { instrumento: true } },
          },
        },
      },
    });
    if (!ultima) return null;

    const vagas: Record<string, number> = {};
    const usuarios = new Set<number>();
    for (const escalacao of ultima.escalacoes) {
      if (
        escalacao.usuario.perfil === PerfilMembro.Sonoplasta ||
        escalacao.musicasEscaladas.length === 0
      )
        continue;
      usuarios.add(escalacao.usuarioId);
      const funcao = this.funcaoPrincipal(
        escalacao.musicasEscaladas.map((m) => m.instrumento),
      );
      vagas[funcao] = (vagas[funcao] ?? 0) + 1;
    }
    const momentos: Record<string, number> = {};
    for (const bloco of ultima.blocos) {
      momentos[bloco.nome] = (momentos[bloco.nome] ?? 0) + bloco._count.musicas;
    }
    return {
      repertorioId: ultima.id,
      nome: ultima.nome,
      dataCulto: isoDataCulto(ultima.dataCulto),
      usuarios,
      vagas,
      momentos: Object.fromEntries(
        Object.entries(momentos)
          .filter(([, quantidade]) => quantidade > 0)
          .sort(([a], [b]) => this.ordemMomento(a) - this.ordemMomento(b)),
      ),
    };
  }

  /** A função que a pessoa mais exerceu na escala (empate: a primeira). */
  private funcaoPrincipal(instrumentos: string[]): string {
    const contagem = new Map<string, number>();
    for (const instrumento of instrumentos) {
      const funcao = funcaoDoInstrumento(instrumento);
      contagem.set(funcao, (contagem.get(funcao) ?? 0) + 1);
    }
    return [...contagem.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }

  private ordemMomento(momento: string): number {
    const indice = ORDEM_MOMENTOS.indexOf(momento);
    return indice === -1 ? ORDEM_MOMENTOS.length : indice;
  }

  /** Quantas escalas cada pessoa recusou no período (as que ainda estão registradas). */
  private async carregarRecusas(igrejaId: number, data: string, meses: number) {
    const dataRef = parseDataIso(data) as Date;
    const recusas = await this.prisma.escalacaoMusico.findMany({
      where: {
        statusPresenca: 'recusado',
        repertorio: {
          igrejaId,
          status: { not: 'reprovado' },
          dataCulto: { gte: menosMeses(dataRef, meses), lt: dataRef },
        },
      },
      select: { usuarioId: true },
    });
    const total = new Map<number, number>();
    recusas.forEach(({ usuarioId }) =>
      total.set(usuarioId, (total.get(usuarioId) ?? 0) + 1),
    );
    return total;
  }

  // ─── Datas ─────────────────────────────────────────────────────────────────

  private validarData(data: string): string {
    if (!parseDataIso(data))
      throw new BadRequestException('Informe a data no formato AAAA-MM-DD.');
    return data;
  }

  private datasDoMes(diasSemana: number[], mes: string): string[] {
    const [ano, numeroMes] = mes.split('-').map(Number);
    if (numeroMes < 1 || numeroMes > 12)
      throw new BadRequestException('Mês inválido.');
    const datas: string[] = [];
    for (let dia = 1; dia <= 31; dia++) {
      const d = new Date(Date.UTC(ano, numeroMes - 1, dia));
      if (d.getUTCMonth() !== numeroMes - 1) break;
      if (diasSemana.includes(d.getUTCDay())) datas.push(isoDataCulto(d));
    }
    return datas;
  }
}
