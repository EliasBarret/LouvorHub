import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MockApiService } from '../../services/mock-api.service';
import { IgrejaService } from '../../services/igreja.service';
import { Repertorio, Tag, Usuario } from '../../models';

@Component({
  selector: 'app-repertorios',
  imports: [CommonModule, FormsModule],
  templateUrl: './repertorios.component.html',
  styleUrl: './repertorios.component.scss',
})
export class RepertoriosComponent implements OnInit {
  searchQuery = '';
  activeTab: 'proximos' | 'passados' = 'proximos';
  tags: Tag[] = [];
  participacoesMap = new Map<number, number>();

  repertorios: Repertorio[] = [];
  isLoading = true;
  usuario: Usuario | null = null;

  get podeCrearRepertorio(): boolean {
    return this.usuario?.perfil === 'ADM' ||
           this.usuario?.perfil === 'Pastor' ||
           this.usuario?.perfil === 'Ministro';
  }

  private readonly MESES = ['JAN','FEV','MAR','ABR','MAI','JUN','JUL','AGO','SET','OUT','NOV','DEZ'];

  constructor(
    private api: MockApiService,
    private igrejaService: IgrejaService,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.loadData();
  }

  private parseDatePt(date: string): Date {
    const [day, month, year] = date.split('/').map(Number);
    return new Date(year, month - 1, day);
  }

  private loadData(): void {
    this.participacoesMap = this.api.getParticipacoesPorRepertorio();

    this.api.getTags().subscribe(res => { this.tags = res.data; });

    this.api.getUsuarioLogado().subscribe(usuRes => {
      const user = usuRes.data;
      this.usuario = user;
      this.api.getRepertorios().subscribe(repsRes => {
        const allReps = repsRes.data.conteudo;
        if (user.perfil === 'ADM' || user.perfil === 'Pastor') {
          // ADM e Pastor (quem aprova) veem todos os repertórios.
          this.repertorios = allReps;
          this.isLoading = false;
        } else if (user.perfil === 'Sonoplasta') {
          this.igrejaService.getIgrejasByUsuarioId(user.id).subscribe({
            next: (membRes) => {
              const igrejaIds = new Set(membRes.data.map((membro) => membro.id));
              this.repertorios = allReps.filter(
                (repertorio) => repertorio.igrejaId != null && igrejaIds.has(repertorio.igrejaId),
              );
              this.isLoading = false;
            },
            error: () => {
              this.repertorios = [];
              this.isLoading = false;
            },
          });
        } else if (user.perfil === 'Musico' || user.perfil === 'Cantor') {
          // Músicos/Cantores vêem apenas repertórios onde foram escalados
          this.repertorios = allReps.filter(r => this.participacoesMap.has(r.id));
          this.isLoading = false;
        } else {
          // Ministro vê os repertórios das suas igrejas
          this.igrejaService.getIgrejasByUsuarioId(user.id).subscribe(membRes => {
            const igrejaIds = new Set(membRes.data.map(m => m.id));
            this.repertorios = allReps.filter(r => !r.igrejaId || igrejaIds.has(r.igrejaId));
            this.isLoading = false;
          });
        }
      });
    });
  }

  private get hoje(): Date {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }

  get proximosCount(): number {
    const hoje = this.hoje;
    return this.repertorios.filter(r => this.parseDatePt(r.dataCulto) >= hoje).length;
  }

  get passadosCount(): number {
    const hoje = this.hoje;
    return this.repertorios.filter(r => this.parseDatePt(r.dataCulto) < hoje).length;
  }

  get filteredRepertorios(): Repertorio[] {
    const hoje = this.hoje;
    const list = this.repertorios.filter(r => {
      const data = this.parseDatePt(r.dataCulto);
      return this.activeTab === 'proximos' ? data >= hoje : data < hoje;
    });
    if (!this.searchQuery) return list;
    const query = this.searchQuery.toLowerCase();
    return list.filter(r => r.nome.toLowerCase().includes(query));
  }

  getDateParts(dataCulto: string): { mes: string; dia: number; ano: number } {
    const d = this.parseDatePt(dataCulto);
    return { mes: this.MESES[d.getMonth()], dia: d.getDate(), ano: d.getFullYear() };
  }

  getParticipacoes(repertorioId: number): number {
    return this.participacoesMap.get(repertorioId) ?? 0;
  }

  setTab(tab: 'proximos' | 'passados'): void {
    this.activeTab = tab;
    this.searchQuery = '';
  }

  openRepertorio(rep: Repertorio): void {
    this.router.navigate(['/repertorios', rep.id]);
  }

  goToNovoRepertorio(): void {
    this.router.navigate(['/repertorios/novo']);
  }

  goToNovaMusica(): void {
    this.router.navigate(['/musicas/nova']);
  }

  getStatusClass(status: string): string {
    return `status-${status}`;
  }

  getStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      aguardando_aprovacao: 'Aguardando Aprovação',
      aprovado: 'Aprovado',
      reprovado: 'Reprovado',
    };
    return labels[status] ?? status;
  }

  getTagCor(tagNome: string): string {
    return this.tags.find(t => t.nome === tagNome)?.cor ?? '#6B7280';
  }
}

