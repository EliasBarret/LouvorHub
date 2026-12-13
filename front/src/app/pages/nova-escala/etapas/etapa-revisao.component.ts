import { ChangeDetectionStrategy, Component, ElementRef, computed, inject } from '@angular/core';
import { conducaoDaMusica, musicasComEquipeDiferente, plural, resumoPaleta, rotuloDataLonga, versaoEmUso } from '../nova-escala.dominio';
import { opcoesParaMembro, opcoesParaMusica } from '../nova-escala.geracao';
import { AlertaRevisao, EtapaNovaEscala, NivelAlerta } from '../nova-escala.models';
import { NovaEscalaStore } from '../nova-escala.store';
import { AvatarMembroComponent } from './avatar-membro.component';
import { PessoaEscalada, SituacaoNaData, pessoaEscalada, situacaoNaData } from './equipe-apoio';

const PONTOS_NO_RESUMO = 5;
const ROTULOS_DAS_ETAPAS = ['Detalhes', 'Músicas', 'Equipe', 'Revisão'];

const NIVEIS: Record<NivelAlerta, { ordem: number; icone: string; leitura: string }> = {
  bloqueio: { ordem: 0, icone: 'error_outline', leitura: 'Impede o envio' },
  grave: { ordem: 1, icone: 'error_outline', leitura: 'Grave' },
  aviso: { ordem: 2, icone: 'warning_amber', leitura: 'Aviso' },
};

interface AlertaDaRevisao extends AlertaRevisao {
  icone: string;
  leitura: string;
  etapaRotulo: string;
}

interface MembroDaRevisao extends PessoaEscalada {
  chave: string;
  situacao: SituacaoNaData | null;
  /** Por que o gerador escolheu a pessoa (escala gerada automaticamente). */
  motivo: string;
  podeTrocar: boolean;
}

/** Etapa 4 — Revisão: resumo, checklist automático e pedido de presença. */
@Component({
  selector: 'app-ne-etapa-revisao',
  imports: [AvatarMembroComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './etapa-revisao.component.html',
  styleUrl: './etapa-revisao.component.scss',
})
export class EtapaRevisaoComponent {
  protected readonly store = inject(NovaEscalaStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly cabecalho = computed(() => {
    const { dataCulto, horario, horarioFim } = this.store.rascunho();
    const periodo = horario && horarioFim ? `${horario}–${horarioFim}` : horario;
    return [dataCulto ? rotuloDataLonga(dataCulto) : 'Sem data', periodo].filter(Boolean).join(' · ');
  });

  protected readonly nome = computed(() => {
    const { nome, tipoCultoNome } = this.store.rascunho();
    return nome.trim() || tipoCultoNome;
  });

  protected readonly resumoDaPaleta = computed(() => resumoPaleta(this.store.rascunho().paleta));

  protected readonly pontosDaPaleta = computed(() =>
    this.store
      .rascunho()
      .paleta.flatMap((item) => item.cores)
      .slice(0, PONTOS_NO_RESUMO),
  );

  /** Do mais grave para o mais leve; dentro de cada nível, a ordem em que o checklist os encontrou. */
  protected readonly alertas = computed<AlertaDaRevisao[]>(() =>
    this.store
      .alertas()
      .map((alerta) => ({
        ...alerta,
        icone: NIVEIS[alerta.nivel].icone,
        leitura: NIVEIS[alerta.nivel].leitura,
        etapaRotulo: ROTULOS_DAS_ETAPAS[alerta.etapa],
      }))
      .sort((a, b) => NIVEIS[a.nivel].ordem - NIVEIS[b.nivel].ordem),
  );

  /** Blocos com o número de cada música na ordem do culto (a contagem segue entre os blocos). */
  protected readonly blocos = computed(() => {
    const rascunho = this.store.rascunho();
    const automatica = rascunho.origem === 'automatica';
    const cadastro = this.store.membrosPorId();
    let numero = 0;
    return this.store.blocos().map((bloco) => ({
      nome: bloco.nome,
      descricao: bloco.descricao,
      musicas: bloco.musicas.map((musica) => ({
        musicaId: musica.musicaId,
        numero: ++numero,
        titulo: musica.titulo,
        detalhe: [
          musica.artista,
          musica.versaoId ? versaoEmUso(musica)?.nome : '',
          musica.tom ? `Tom ${musica.tom}` : '',
          musica.sequenciaTons?.length ? musica.sequenciaTons.join(' → ') : '',
        ]
          .filter(Boolean)
          .join(' · '),
        conducao: this.nomeDaConducao(conducaoDaMusica(rascunho, musica), cadastro),
        motivo: automatica ? (rascunho.motivos.musicas[musica.musicaId] ?? []).slice(0, 2).join(' · ') : '',
        podeTrocar: automatica && opcoesParaMusica(rascunho, musica.musicaId).length > 0,
      })),
    }));
  });

  protected readonly membros = computed<MembroDaRevisao[]>(() => {
    const rascunho = this.store.rascunho();
    const automatica = rascunho.origem === 'automatica';
    const cadastro = this.store.membrosPorId();
    const disponibilidade = this.store.disponibilidade();
    return this.store.equipe().map((escalado) => ({
      ...pessoaEscalada(escalado, cadastro),
      chave: `${escalado.usuarioId}:${escalado.funcao}`,
      situacao: situacaoNaData(disponibilidade.get(escalado.usuarioId)),
      motivo: automatica ? (rascunho.motivos.equipe[escalado.usuarioId] ?? [])[0] ?? '' : '',
      podeTrocar: automatica && opcoesParaMembro(rascunho, escalado.usuarioId).length > 0,
    }));
  });

  protected readonly dicaDaEquipe = computed(() => {
    const rascunho = this.store.rascunho();
    if (rascunho.modo === 'mesma') return 'Mesma equipe em todas as músicas.';
    const diferentes = plural(musicasComEquipeDiferente(rascunho), 'música diferente', 'músicas diferentes');
    return `Equipe por música · ${diferentes} do padrão.`;
  });

  protected readonly textoDaPresenca = computed(() =>
    this.store.rascunho().pedirConfirmacao
      ? `${plural(this.store.equipe().length, 'pessoa vai', 'pessoas vão')} receber o pedido ao enviar`
      : 'Desligado: os escalados recebem só o aviso',
  );

  private nomeDaConducao(usuarioId: number | null, cadastro: ReturnType<NovaEscalaStore['membrosPorId']>): string {
    if (usuarioId === null) return '';
    return cadastro.get(usuarioId)?.primeiroNome ?? `#${usuarioId}`;
  }

  /** A etapa nova abre no topo, não onde a rolagem estava na revisão. */
  protected irPara(etapa: EtapaNovaEscala): void {
    this.store.irParaEtapa(etapa);
    this.host.nativeElement.closest('.ne-pagina')?.scrollIntoView({ block: 'start' });
  }

  protected trocarMusica(musicaId: number): void {
    this.store.abrirFolha({ tipo: 'trocar', item: 'musica', id: musicaId });
  }

  protected trocarMembro(usuarioId: number): void {
    this.store.abrirFolha({ tipo: 'trocar', item: 'membro', id: usuarioId });
  }
}
