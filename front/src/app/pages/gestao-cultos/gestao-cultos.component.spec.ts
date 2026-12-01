import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiResponse, TipoCulto } from '../../models';
import { IgrejaService } from '../../services/igreja.service';
import { TiposCultoService } from '../../services/tipos-culto.service';
import { GestaoCultosComponent } from './gestao-cultos.component';

const resposta = <T>(data: T): ApiResponse<T> => ({ data, sucesso: true, mensagem: '', timestamp: '' });

describe('GestaoCultosComponent - dias da semana', () => {
  const noite: TipoCulto = { id: 1, nome: 'Culto da Família', horario: '19:00', diasSemana: [0, 3] };
  const vigilia: TipoCulto = { id: 2, nome: 'Vigília', horario: '22:00', diasSemana: [] };
  let cultos: jasmine.SpyObj<TiposCultoService>;

  const abrir = (): ComponentFixture<GestaoCultosComponent> => {
    const fixture = TestBed.createComponent(GestaoCultosComponent);
    fixture.detectChanges();
    return fixture;
  };

  const raiz = (fixture: ComponentFixture<unknown>): HTMLElement => fixture.nativeElement as HTMLElement;

  const chip = (fixture: ComponentFixture<unknown>, dia: string): HTMLButtonElement => {
    const encontrado = Array.from(raiz(fixture).querySelectorAll<HTMLButtonElement>('.dia-chip')).find(
      item => item.getAttribute('aria-label') === dia,
    );
    if (!encontrado) throw new Error(`Chip "${dia}" não encontrado`);
    return encontrado;
  };

  const marcados = (fixture: ComponentFixture<unknown>): string[] =>
    Array.from(raiz(fixture).querySelectorAll<HTMLButtonElement>('.dia-chip'))
      .filter(item => item.getAttribute('aria-pressed') === 'true')
      .map(item => item.textContent?.trim() ?? '');

  const editarPrimeiro = (fixture: ComponentFixture<unknown>): void => {
    raiz(fixture).querySelector<HTMLButtonElement>('.action-btn.edit')?.click();
    fixture.detectChanges();
  };

  beforeEach(() => {
    cultos = jasmine.createSpyObj('TiposCultoService', ['getAll', 'create', 'update', 'delete']);
    cultos.getAll.and.returnValue(of(resposta([noite, vigilia])));
    cultos.update.and.returnValue(of(resposta(noite)));
    TestBed.configureTestingModule({
      imports: [GestaoCultosComponent],
      providers: [
        { provide: TiposCultoService, useValue: cultos },
        { provide: IgrejaService, useValue: { getIgrejas: () => of(resposta([])) } },
      ],
    });
  });

  it('mostra os dias de cada culto como selo e avisa quando não há dias definidos', () => {
    const cartoes = Array.from(raiz(abrir()).querySelectorAll('.culto-card'));

    expect(cartoes[0].querySelector('.dias-selo')?.textContent).toContain('Dom · Qua');
    expect(cartoes[0].textContent).not.toContain('Sem dias definidos');
    expect(cartoes[1].querySelector('.dias-selo')).toBeNull();
    expect(cartoes[1].textContent).toContain('Sem dias definidos');
  });

  it('carrega os dias ao editar e envia a lista ordenada', () => {
    const fixture = abrir();

    editarPrimeiro(fixture);
    expect(marcados(fixture)).toEqual(['Dom', 'Qua']);
    expect(raiz(fixture).textContent).toContain('Usado para sugerir a data ao criar uma escala.');

    chip(fixture, 'Sábado').click();
    chip(fixture, 'Domingo').click();
    fixture.detectChanges();
    expect(marcados(fixture)).toEqual(['Qua', 'Sáb']);

    fixture.componentInstance.salvar();
    expect(cultos.update).toHaveBeenCalledWith(1, jasmine.objectContaining({ diasSemana: [3, 6] }));
  });

  it('envia lista vazia ao desmarcar todos os dias, para limpar os já cadastrados', () => {
    const fixture = abrir();

    editarPrimeiro(fixture);
    chip(fixture, 'Domingo').click();
    chip(fixture, 'Quarta-feira').click();
    fixture.detectChanges();
    expect(marcados(fixture)).toEqual([]);

    fixture.componentInstance.salvar();
    expect(cultos.update).toHaveBeenCalledWith(1, jasmine.objectContaining({ diasSemana: [] }));
  });

  it('cria o culto com os dias marcados em ordem, partindo de um formulário sem dias', () => {
    cultos.create.and.returnValue(of(resposta({ ...noite, id: 3 })));
    const fixture = abrir();

    fixture.componentInstance.abrirEdicao(noite);
    fixture.componentInstance.abrirNovo();
    fixture.detectChanges();
    expect(marcados(fixture)).toEqual([]);

    fixture.componentInstance.formNome = 'Culto da Família';
    fixture.componentInstance.formHorario = '19:00';
    chip(fixture, 'Quarta-feira').click();
    chip(fixture, 'Domingo').click();
    fixture.detectChanges();
    expect(chip(fixture, 'Domingo').getAttribute('aria-pressed')).toBe('true');

    fixture.componentInstance.salvar();
    expect(cultos.create).toHaveBeenCalledWith(
      jasmine.objectContaining({ nome: 'Culto da Família', diasSemana: [0, 3] }),
    );
  });
});
