import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MockApiService } from '../../services/mock-api.service';
import { Usuario, Stat, Escalacao, StatusPresenca } from '../../models';

interface SeloPresenca {
  status: StatusPresenca;
  rotulo: string;
  icone: string;
}

const SELOS_PRESENCA: Record<StatusPresenca, SeloPresenca> = {
  pendente: { status: 'pendente', rotulo: 'Confirmar presença', icone: 'schedule' },
  confirmado: { status: 'confirmado', rotulo: 'Presença confirmada', icone: 'check_circle' },
  recusado: { status: 'recusado', rotulo: 'Não poderei', icone: 'cancel' },
};

@Component({
  selector: 'app-home',
  imports: [CommonModule, RouterLink],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss'
})
export class HomeComponent implements OnInit {
  usuario: Usuario | null = null;
  stats: Stat[] = [];
  escalacoes: Escalacao[] = [];
  carregandoEscalacoes = true;
  erroEscalacoes = false;
  readonly somenteEscalacoes: boolean;

  constructor(private api: MockApiService, route: ActivatedRoute) {
    this.somenteEscalacoes = route.snapshot.data['somenteEscalacoes'] === true;
  }

  ngOnInit(): void {
    if (!this.somenteEscalacoes) {
      this.api.getUsuarioLogado().subscribe(res => {
        this.usuario = res.data;
      });
      this.api.getStats().subscribe(res => {
        this.stats = res.data;
      });
    }
    this.api.getEscalacoes().subscribe({
      next: res => {
        this.escalacoes = res.data;
        this.carregandoEscalacoes = false;
      },
      error: () => {
        this.erroEscalacoes = true;
        this.carregandoEscalacoes = false;
      },
    });
  }

  seloPresenca(esc: Escalacao): SeloPresenca | null {
    return esc.pedirConfirmacao ? SELOS_PRESENCA[esc.statusPresenca ?? 'pendente'] : null;
  }
}
