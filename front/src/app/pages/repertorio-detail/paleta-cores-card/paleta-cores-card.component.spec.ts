import { TestBed } from '@angular/core/testing';
import { PaletaCoresCardComponent } from './paleta-cores-card.component';

describe('PaletaCoresCardComponent', () => {
  it('lista cada vestimenta com o nome das cores (hex quando não há nome) e ignora cores inválidas', () => {
    const fixture = TestBed.createComponent(PaletaCoresCardComponent);
    fixture.componentRef.setInput('paleta', [
      { descricao: 'Camisa', cores: ['#2196F3', '#D81B60'] },
      { descricao: 'Calça', cores: ['#123abc', 'azul'] },
      { descricao: 'Sem cor válida', cores: ['azul'] },
    ]);
    fixture.detectChanges();

    const itens: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.paleta-item'));
    expect(itens.map(item => item.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Camisa azul rosa',
      'Calça #123ABC',
    ]);
    expect(fixture.nativeElement.querySelector('.paleta-ponto').style.backgroundColor).toBe('rgb(33, 150, 243)');
  });
});
