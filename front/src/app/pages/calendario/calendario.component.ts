import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { RepertorioService } from '../../services/repertorio.service';
import { AuthService } from '../../services/auth.service';
import { Repertorio } from '../../models';

type Modo = 'mes' | 'lista';

interface CalendarEvent {
  repertorioId: number;
  titulo: string;
  tipoCulto: string;
  local: string;
  horario: string;
  horarioFim: string;
  minhaEscala: boolean;
  pendente: boolean;
  passado: boolean;
}

interface CalendarDay {
  date: Date | null;
  key: string;
  events: CalendarEvent[];
  fimDeSemana: boolean;
}

interface DiaAgenda {
  date: Date;
  key: string;
  events: CalendarEvent[];
}

const MODO_KEY = 'louvorhub.calendario.modo';
const MAX_EVENTOS_CELULA = 3;

@Component({
  selector: 'app-calendario',
  imports: [CommonModule],
  templateUrl: './calendario.component.html',
  styleUrl: './calendario.component.scss',
})
export class CalendarioComponent implements OnInit {
  @ViewChild('listaAgenda') listaAgenda?: ElementRef<HTMLElement>;

  viewYear = new Date().getFullYear();
  viewMonth = new Date().getMonth();
  selecionado: Date = this.inicioDoDia(new Date());
  modo: Modo = (localStorage.getItem(MODO_KEY) as Modo) === 'lista' ? 'lista' : 'mes';

  weeks: CalendarDay[][] = [];
  agenda: DiaAgenda[] = [];
  loading = true;
  erro = false;
  temOutrosCultos = false;

  readonly maxEventosCelula = MAX_EVENTOS_CELULA;
  readonly diasSemana = [
    { curto: 'D', medio: 'DOM' },
    { curto: 'S', medio: 'SEG' },
    { curto: 'T', medio: 'TER' },
    { curto: 'Q', medio: 'QUA' },
    { curto: 'Q', medio: 'QUI' },
    { curto: 'S', medio: 'SEX' },
    { curto: 'S', medio: 'SÁB' },
  ];
  private readonly MESES = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
  ];
  private readonly DIAS_EXTENSO = [
    'Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira',
    'Quinta-feira', 'Sexta-feira', 'Sábado',
  ];

  /** Eventos indexados por dia (yyyy-mm-dd), já ordenados por horário. */
  private eventosPorDia = new Map<string, CalendarEvent[]>();
  private toqueInicio: { x: number; y: number } | null = null;

  constructor(
    private repertorioService: RepertorioService,
    private authService: AuthService,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.buildCalendar();
    // A visibilidade (quem vê qual repertório) é decidida pelo servidor a partir do token:
    // aqui não há filtro por perfil, só a marcação de "minha escala".
    this.repertorioService.getRepertorios(0, 500).subscribe({
      next: res => {
        this.indexarEventos(res.data.conteudo);
        this.loading = false;
        this.buildCalendar();
      },
      error: () => {
        this.erro = true;
        this.loading = false;
        this.buildCalendar();
      },
    });
  }

  // ─── Rótulos ────────────────────────────────────────────────────────────────

  get nomeMes(): string {
    return this.MESES[this.viewMonth];
  }

  get tituloSelecionado(): string {
    return this.rotuloDia(this.selecionado);
  }

  get eventosSelecionados(): CalendarEvent[] {
    return this.eventosPorDia.get(this.chave(this.selecionado)) ?? [];
  }

  rotuloDia(date: Date): string {
    const mes = this.MESES[date.getMonth()].toLowerCase();
    return `${this.DIAS_EXTENSO[date.getDay()]}, ${date.getDate()} de ${mes}`;
  }

  // ─── Navegação ──────────────────────────────────────────────────────────────

  setModo(modo: Modo): void {
    if (this.modo === modo) return;
    this.modo = modo;
    localStorage.setItem(MODO_KEY, modo);
    if (modo === 'lista') this.rolarParaSelecionado();
  }

  prevMonth(): void {
    this.mudarMes(-1);
  }

  nextMonth(): void {
    this.mudarMes(1);
  }

  goToToday(): void {
    const hoje = this.inicioDoDia(new Date());
    this.viewYear = hoje.getFullYear();
    this.viewMonth = hoje.getMonth();
    this.selecionado = hoje;
    this.buildCalendar();
    this.rolarParaSelecionado();
  }

  selecionar(day: CalendarDay): void {
    if (day.date) this.selecionado = day.date;
  }

  abrir(event: CalendarEvent, domEvent?: Event): void {
    domEvent?.stopPropagation();
    this.router.navigate(['/repertorios', event.repertorioId]);
  }

  /** No desktop o chip abre o culto; no celular (chips viram barras) o toque só seleciona o dia. */
  abrirChip(event: CalendarEvent, domEvent: Event): void {
    if (window.matchMedia('(min-width: 769px)').matches) this.abrir(event, domEvent);
  }

  onTouchStart(ev: TouchEvent): void {
    const t = ev.changedTouches[0];
    this.toqueInicio = { x: t.clientX, y: t.clientY };
  }

  onTouchEnd(ev: TouchEvent): void {
    if (!this.toqueInicio) return;
    const t = ev.changedTouches[0];
    const dx = t.clientX - this.toqueInicio.x;
    const dy = t.clientY - this.toqueInicio.y;
    this.toqueInicio = null;
    // Só considera gesto horizontal claro, para não brigar com a rolagem da página.
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    this.mudarMes(dx < 0 ? 1 : -1);
  }

  // ─── Estado de cada dia ─────────────────────────────────────────────────────

  isToday(date: Date | null): boolean {
    return !!date && this.mesmoDia(date, new Date());
  }

  isSelected(date: Date | null): boolean {
    return !!date && this.mesmoDia(date, this.selecionado);
  }

  // ─── Montagem ───────────────────────────────────────────────────────────────

  private mudarMes(delta: number): void {
    const alvo = new Date(this.viewYear, this.viewMonth + delta, 1);
    this.viewYear = alvo.getFullYear();
    this.viewMonth = alvo.getMonth();
    // Como no iOS: no mês atual volta para hoje; nos demais seleciona o dia 1.
    const hoje = this.inicioDoDia(new Date());
    this.selecionado =
      hoje.getFullYear() === this.viewYear && hoje.getMonth() === this.viewMonth ? hoje : alvo;
    this.buildCalendar();
    if (this.modo === 'lista') this.rolarParaSelecionado();
  }

  private indexarEventos(reps: Repertorio[]): void {
    const usuarioId = this.authService.getUsuarioLogado()?.id;
    const hoje = this.inicioDoDia(new Date());
    const mapa = new Map<string, CalendarEvent[]>();
    let temOutros = false;

    for (const r of reps) {
      const date = this.parseDataCulto(r.dataCulto);
      if (!date) continue;
      const minhaEscala = usuarioId != null && !!r.escalacoes?.some(e => e.usuarioId === usuarioId);
      if (!minhaEscala) temOutros = true;
      const key = this.chave(date);
      const lista = mapa.get(key) ?? [];
      lista.push({
        repertorioId: r.id,
        titulo: r.nome,
        tipoCulto: r.tipoCulto ?? '',
        local: r.localCulto ?? '',
        horario: r.horario ?? '',
        horarioFim: r.horarioFim ?? '',
        minhaEscala,
        pendente: r.status === 'aguardando_aprovacao',
        passado: date < hoje,
      });
      mapa.set(key, lista);
    }

    for (const lista of mapa.values()) {
      lista.sort((a, b) => (a.horario || '99:99').localeCompare(b.horario || '99:99'));
    }
    this.eventosPorDia = mapa;
    this.temOutrosCultos = temOutros;
  }

  private buildCalendar(): void {
    const firstDay = new Date(this.viewYear, this.viewMonth, 1);
    const totalDias = new Date(this.viewYear, this.viewMonth + 1, 0).getDate();
    const allDays: CalendarDay[] = [];
    const vazio = (): CalendarDay => ({ date: null, key: '', events: [], fimDeSemana: false });

    for (let i = 0; i < firstDay.getDay(); i++) allDays.push(vazio());

    this.agenda = [];
    for (let d = 1; d <= totalDias; d++) {
      const date = new Date(this.viewYear, this.viewMonth, d);
      const key = this.chave(date);
      const events = this.eventosPorDia.get(key) ?? [];
      const dow = date.getDay();
      allDays.push({ date, key, events, fimDeSemana: dow === 0 || dow === 6 });
      if (events.length) this.agenda.push({ date, key, events });
    }

    while (allDays.length % 7 !== 0) allDays.push(vazio());

    this.weeks = [];
    for (let i = 0; i < allDays.length; i += 7) {
      this.weeks.push(allDays.slice(i, i + 7));
    }
  }

  /** Na lista, leva o dia selecionado (ou o próximo com cultos) para o topo. */
  private rolarParaSelecionado(): void {
    setTimeout(() => {
      const raiz = this.listaAgenda?.nativeElement;
      if (!raiz) return;
      const alvo = this.agenda.find(d => d.date >= this.selecionado);
      const el = alvo ? raiz.querySelector<HTMLElement>(`[data-dia="${alvo.key}"]`) : null;
      el?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  }

  // ─── Datas ──────────────────────────────────────────────────────────────────

  /** dataCulto chega formatada como "DD/MM/YYYY" pelo service. */
  private parseDataCulto(valor: string): Date | null {
    const partes = (valor ?? '').split('/').map(Number);
    if (partes.length !== 3 || partes.some(isNaN)) return null;
    return new Date(partes[2], partes[1] - 1, partes[0]);
  }

  private chave(date: Date): string {
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${m}-${d}`;
  }

  private inicioDoDia(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  private mesmoDia(a: Date, b: Date): boolean {
    return (
      a.getDate() === b.getDate() &&
      a.getMonth() === b.getMonth() &&
      a.getFullYear() === b.getFullYear()
    );
  }
}
