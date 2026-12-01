import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IgrejaService } from '../../services/igreja.service';
import { UsuarioService } from '../../services/usuario.service';
import { Igreja, MembroIgreja, Perfil, Usuario } from '../../models';

interface IgrejaEdicao {
  igreja: Igreja;
  selecionada: boolean;
  perfil: Perfil;
}

@Component({
  selector: 'app-gestao-usuarios',
  imports: [CommonModule, FormsModule],
  templateUrl: './gestao-usuarios.component.html',
  styleUrl: './gestao-usuarios.component.scss',
})
export class GestaoUsuariosComponent implements OnInit {
  readonly perfisIgreja: { valor: Perfil; rotulo: string }[] = [
    { valor: 'ADM', rotulo: 'Administrador da igreja' },
    { valor: 'Pastor', rotulo: 'Pastor' },
    { valor: 'Ministro', rotulo: 'Ministro de Louvor' },
    { valor: 'Musico', rotulo: 'Músico' },
    { valor: 'Cantor', rotulo: 'Cantor(a)' },
  ];

  usuarios: Usuario[] = [];
  igrejas: Igreja[] = [];
  igrejasEdicao: IgrejaEdicao[] = [];
  usuarioSelecionado: Usuario | null = null;
  pagina = 0;
  readonly tamanhoPagina = 50;
  totalUsuarios = 0;
  carregando = true;
  carregandoIgrejas = true;
  igrejasCarregadas = false;
  salvando = false;
  erro = '';
  sucesso = '';
  erroIgrejas = '';
  funcao = '';
  ministerio = '';
  instrumentos = '';

  constructor(
    private usuarioService: UsuarioService,
    private igrejaService: IgrejaService,
  ) {}

  ngOnInit(): void {
    this.carregarUsuarios();
    this.igrejaService.getIgrejas().subscribe({
      next: (res) => {
        this.igrejas = res.data;
        this.igrejasCarregadas = true;
        this.carregandoIgrejas = false;
      },
      error: (error: { error?: { message?: string }; message?: string }) => {
        this.erroIgrejas = error.error?.message ?? error.message ?? 'Não foi possível carregar as igrejas.';
        this.carregandoIgrejas = false;
      },
    });
  }

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.totalUsuarios / this.tamanhoPagina));
  }

  carregarUsuarios(): void {
    this.carregando = true;
    this.erro = '';
    this.usuarioService.getUsuarios(this.pagina, this.tamanhoPagina).subscribe({
      next: (res) => {
        this.usuarios = res.data.conteudo;
        this.totalUsuarios = res.data.total;
        this.carregando = false;
      },
      error: (error: { error?: { message?: string }; message?: string }) => {
        this.erro = error.error?.message ?? error.message ?? 'Não foi possível carregar os usuários.';
        this.carregando = false;
      },
    });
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
    this.instrumentos = (usuario.instrumentos ?? []).join(', ');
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

  cancelarEdicao(): void {
    this.usuarioSelecionado = null;
    this.erro = '';
  }

  salvar(): void {
    if (!this.usuarioSelecionado) return;
    this.salvando = true;
    this.erro = '';
    this.sucesso = '';
    const form = {
      funcao: this.funcao.trim(),
      ministerio: this.ministerio.trim(),
      instrumentos: [...new Set(this.instrumentos.split(',').map((item) => item.trim()).filter(Boolean))],
      igrejas: this.igrejasEdicao
        .filter((item) => item.selecionada)
        .map((item) => ({ igrejaId: item.igreja.id, perfil: item.perfil })),
    };

    this.usuarioService.updateUsuarioAdmin(this.usuarioSelecionado.id, form).subscribe({
      next: (res) => {
        this.usuarios = this.usuarios.map((usuario) =>
          usuario.id === res.data.id ? res.data : usuario,
        );
        this.usuarioSelecionado = res.data;
        this.salvando = false;
        this.sucesso = 'Dados do usuário atualizados com sucesso.';
      },
      error: (error: { error?: { message?: string }; message?: string }) => {
        this.erro = error.error?.message ?? error.message ?? 'Não foi possível salvar as alterações.';
        this.salvando = false;
      },
    });
  }

  igrejasDoUsuario(usuario: Usuario): string {
    return (usuario.membros ?? []).map((membro: MembroIgreja) => membro.igreja?.nome).filter(Boolean).join(', ')
      || 'Sem igreja vinculada';
  }
}
