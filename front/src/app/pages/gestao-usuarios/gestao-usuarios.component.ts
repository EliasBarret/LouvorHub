import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Observable, Subject, Subscription, catchError, debounceTime, distinctUntilChanged, map, of } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { IgrejaService } from '../../services/igreja.service';
import { IndisponibilidadeService } from '../../services/indisponibilidade.service';
import { UsuarioService } from '../../services/usuario.service';
import { Igreja, Indisponibilidade, MembroIgreja, Perfil, Usuario } from '../../models';
import { formatarIntervalo } from '../../utils/indisponibilidade-datas';
import { mensagemDoErro } from '../../utils/mensagem-erro';

interface IgrejaEdicao {
  igreja: Igreja;
  selecionada: boolean;
  perfil: Perfil;
}

type ResultadoAusencias = { itens: Indisponibilidade[]; erro?: never } | { erro: string; itens?: never };

@Component({
  selector: 'app-gestao-usuarios',
  imports: [CommonModule, FormsModule],
  templateUrl: './gestao-usuarios.component.html',
  styleUrl: './gestao-usuarios.component.scss',
})
export class GestaoUsuariosComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly buscaAlterada = new Subject<string>();
  private readonly authService = inject(AuthService);
  private readonly indisponibilidades = inject(IndisponibilidadeService);
  private consultaUsuarios?: Subscription;

  readonly perfisIgreja: { valor: Perfil; rotulo: string }[] = [
    { valor: 'ADM', rotulo: 'Administrador da igreja' },
    { valor: 'Pastor', rotulo: 'Pastor' },
    { valor: 'Ministro', rotulo: 'Ministro de Louvor' },
    { valor: 'Sonoplasta', rotulo: 'Sonoplasta' },
    { valor: 'Musico', rotulo: 'Músico' },
    { valor: 'Cantor', rotulo: 'Cantor(a)' },
  ];
  readonly perfisDisponiveis: { valor: Perfil; rotulo: string }[] = [
    { valor: 'ADM', rotulo: 'Administrador' },
    { valor: 'Pastor', rotulo: 'Pastor' },
    { valor: 'Ministro', rotulo: 'Ministro de Louvor' },
    { valor: 'Sonoplasta', rotulo: 'Sonoplasta (somente leitura)' },
    { valor: 'Musico', rotulo: 'Músico' },
    { valor: 'Cantor', rotulo: 'Cantor(a)' },
  ];

  usuarios: Usuario[] = [];
  igrejas: Igreja[] = [];
  igrejasEdicao: IgrejaEdicao[] = [];
  usuarioSelecionado: Usuario | null = null;
  usuarioParaExcluir: Usuario | null = null;
  busca = '';
  somenteComAusencias = false;
  historicoAusencias: { usuarioId: number; resultado$: Observable<ResultadoAusencias> } | null = null;
  readonly formatarIntervalo = formatarIntervalo;
  pagina = 0;
  readonly tamanhoPagina = 50;
  totalUsuarios = 0;
  carregando = true;
  carregandoIgrejas = true;
  igrejasCarregadas = false;
  salvando = false;
  excluindo = false;
  erro = '';
  erroLista = '';
  sucesso = '';
  erroIgrejas = '';
  funcao = '';
  ministerio = '';
  perfil: Perfil = 'Musico';
  instrumentoInput = '';
  instrumentos: string[] = [];

  constructor(
    private usuarioService: UsuarioService,
    private igrejaService: IgrejaService,
  ) {}

  ngOnInit(): void {
    this.carregarUsuarios();
    this.buscaAlterada
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.pagina = 0;
        this.carregarUsuarios();
      });

    this.igrejaService.getIgrejas().subscribe({
      next: (res) => {
        this.igrejas = res.data;
        this.igrejasCarregadas = true;
        this.carregandoIgrejas = false;
      },
      error: (error: { error?: { message?: string | string[] }; message?: string }) => {
        this.erroIgrejas = this.mensagemErro(error, 'Não foi possível carregar as igrejas.');
        this.carregandoIgrejas = false;
      },
    });
  }

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.totalUsuarios / this.tamanhoPagina));
  }

  get usuarioLogadoId(): number | undefined {
    return this.authService.getUsuarioLogado()?.id;
  }

  buscarUsuarios(busca: string): void {
    this.busca = busca;
    this.buscaAlterada.next(busca.trim());
  }

  filtrarAusencias(somenteComAusencias: boolean): void {
    this.somenteComAusencias = somenteComAusencias;
    this.pagina = 0;
    this.carregarUsuarios();
  }

  carregarUsuarios(): void {
    this.consultaUsuarios?.unsubscribe();
    this.historicoAusencias = null;
    this.carregando = true;
    this.erro = '';
    this.erroLista = '';
    this.consultaUsuarios = this.usuarioService
      .getUsuarios(this.pagina, this.tamanhoPagina, this.busca, this.somenteComAusencias)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.usuarios = res.data.conteudo;
          this.totalUsuarios = res.data.total;
          this.carregando = false;
        },
        error: (error: { error?: { message?: string | string[] }; message?: string }) => {
          this.erroLista = this.mensagemErro(error, 'Não foi possível carregar os usuários.');
          this.carregando = false;
        },
      });
  }

  carregarAusencias(usuarioId: number): void {
    const falha = 'Não foi possível carregar as ausências.';
    this.historicoAusencias = {
      usuarioId,
      resultado$: this.indisponibilidades.listarDoUsuario(usuarioId).pipe(
        map(res => res.sucesso ? { itens: res.data } : { erro: res.mensagem || falha }),
        catchError((erro: unknown) => of({ erro: mensagemDoErro(erro, falha) })),
      ),
    };
  }

  mudarPagina(pagina: number): void {
    if (pagina < 0 || pagina >= this.totalPaginas) return;
    this.pagina = pagina;
    this.usuarioSelecionado = null;
    this.carregarUsuarios();
  }

  editarUsuario(usuario: Usuario): void {
    if (!this.igrejasCarregadas) return;
    this.usuarioSelecionado = usuario;
    this.funcao = usuario.funcao ?? '';
    this.ministerio = usuario.ministerio ?? '';
    this.perfil = usuario.perfil ?? 'Musico';
    this.instrumentos = [...(usuario.instrumentos ?? [])];
    this.instrumentoInput = '';
    const vinculos = new Map((usuario.membros ?? []).map((membro) => [membro.igrejaId, membro]));
    this.igrejasEdicao = this.igrejas.map((igreja) => {
      const vinculo = vinculos.get(igreja.id);
      return {
        igreja,
        selecionada: !!vinculo,
        perfil: vinculo?.perfil ?? 'Musico',
      };
    });
    this.erro = '';
    this.sucesso = '';
  }

  salvar(): void {
    if (!this.usuarioSelecionado) return;
    this.salvando = true;
    this.erro = '';
    this.sucesso = '';
    const form = {
      funcao: this.funcao.trim(),
      ministerio: this.ministerio.trim(),
      perfil: this.perfil,
      instrumentos: this.instrumentos,
      igrejas: this.igrejasEdicao
        .filter((item) => item.selecionada)
        .map((item) => ({ igrejaId: item.igreja.id, perfil: item.perfil })),
    };

    this.usuarioService.updateUsuarioAdmin(this.usuarioSelecionado.id, form).subscribe({
      next: (res) => {
        if (!res.sucesso) {
          this.erro = res.mensagem || 'Não foi possível salvar as alterações.';
          this.salvando = false;
          return;
        }
        this.usuarios = this.usuarios.map((usuario) =>
          usuario.id === res.data.id ? res.data : usuario,
        );
        this.salvando = false;
        this.usuarioSelecionado = null;
        this.sucesso = 'Dados do usuário atualizados com sucesso.';
      },
      error: (error: { error?: { message?: string | string[] }; message?: string }) => {
        this.erro = this.mensagemErro(error, 'Não foi possível salvar as alterações.');
        this.salvando = false;
      },
    });
  }

  adicionarInstrumento(): void {
    const nome = this.instrumentoInput.trim();
    if (!nome || this.instrumentos.some((item) => item.toLocaleLowerCase() === nome.toLocaleLowerCase())) {
      return;
    }
    this.instrumentos = [...this.instrumentos, nome];
    this.instrumentoInput = '';
  }

  removerInstrumento(instrumento: string): void {
    this.instrumentos = this.instrumentos.filter((item) => item !== instrumento);
  }

  prepararExclusao(usuario: Usuario): void {
    if (usuario.id === this.usuarioLogadoId) return;
    this.usuarioParaExcluir = usuario;
    this.erro = '';
  }

  cancelarExclusao(): void {
    if (this.excluindo) return;
    this.usuarioParaExcluir = null;
    this.erro = '';
  }

  excluirUsuario(): void {
    if (!this.usuarioParaExcluir || this.excluindo) return;
    const id = this.usuarioParaExcluir.id;
    this.excluindo = true;
    this.erro = '';
    this.usuarioService.deleteUsuarioAdmin(id).subscribe({
      next: () => {
        const nome = this.usuarioParaExcluir?.nome ?? 'Usuário';
        this.totalUsuarios = Math.max(0, this.totalUsuarios - 1);
        this.usuarioParaExcluir = null;
        this.excluindo = false;
        this.sucesso = `${nome} foi excluído.`;
        if (this.usuarios.length === 1 && this.pagina > 0) this.pagina--;
        this.carregarUsuarios();
      },
      error: (error: { error?: { message?: string | string[] }; message?: string }) => {
        this.erro = this.mensagemErro(error, 'Não foi possível excluir o usuário.');
        this.excluindo = false;
      },
    });
  }

  fecharEdicao(): void {
    if (this.salvando) return;
    this.usuarioSelecionado = null;
    this.erro = '';
  }

  perfilLabel(perfil?: Perfil): string {
    const labels: Record<Perfil, string> = {
      ADM: 'Administrador',
      Pastor: 'Pastor',
      Ministro: 'Ministro',
      Sonoplasta: 'Sonoplasta',
      Musico: 'Músico',
      Cantor: 'Cantor(a)',
    };
    return perfil ? labels[perfil] : 'Perfil não informado';
  }

  igrejasDoUsuario(usuario: Usuario): string {
    return (usuario.membros ?? []).map((membro: MembroIgreja) => membro.igreja?.nome).filter(Boolean).join(', ')
      || 'Sem igreja vinculada';
  }

  private mensagemErro(
    error: { error?: { message?: string | string[] }; message?: string },
    fallback: string,
  ): string {
    const message = error.error?.message ?? error.message;
    return Array.isArray(message) ? message.join(', ') : message ?? fallback;
  }
}
