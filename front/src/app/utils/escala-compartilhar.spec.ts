import { Repertorio } from '../models';
import { gerarTextoEscala, montarEscalaCompartilhada, montarItensRoteiro, partesDataCulto } from './escala-compartilhar';

const repertorio = {
  id: 1,
  nome: 'Culto Celebração',
  dataCulto: '30/11/2026',
  horario: '18:00',
  localCulto: 'Templo',
  aviso: '  Chegar 30 min antes  ',
  blocos: [
    {
      id: 1,
      nome: 'Abertura',
      descricao: null,
      ordem: 1,
      musicas: [{ id: 10, titulo: 'Rio de vida', artista: 'Kleber Lucas', tom: 'G', tomOverride: null, cantores: [], musicos: [] }],
    },
    {
      id: 2,
      nome: 'Adorações',
      descricao: 'Momento livre',
      ordem: 2,
      musicas: [
        {
          id: 11,
          titulo: 'Vitorioso És',
          artista: 'Gabriel Guedes',
          tom: 'C',
          tomOverride: 'A',
          cantores: [{ id: 5, nome: 'Larissa Souza', email: '' }],
          musicos: [{ id: 6, nome: 'Elias Filho', email: '', instrumento: 'baixo' }],
        },
      ],
    },
  ],
} as unknown as Repertorio;

describe('compartilhamento da escala', () => {
  const escala = montarEscalaCompartilhada(repertorio);

  it('numera as músicas continuamente entre blocos e respeita a opção de tons', () => {
    const musicas = montarItensRoteiro(escala, ['musicas', 'tons', 'roteiro'])
      .filter(item => item.tipo === 'musica');
    expect(musicas.map(item => item.numero)).toEqual([1, 2]);
    expect(musicas[1]).toEqual(jasmine.objectContaining({ titulo: 'Vitorioso És', tom: 'A' }));

    const semTons = montarItensRoteiro(escala, ['musicas']);
    expect(semTons.every(item => item.tipo !== 'musica' || item.tom === null)).toBeTrue();
    expect(semTons.some(item => item.tipo === 'bloco')).toBeFalse();
  });

  it('inclui a equipe de cada música apenas quando a opção de músicos está ligada', () => {
    const comMusicos = montarItensRoteiro(escala, ['musicas', 'musicos']).filter(item => item.tipo === 'musica');
    expect(comMusicos[1]).toEqual(jasmine.objectContaining({ equipe: ['Cantor: Larissa', 'Baixo: Elias'] }));
    expect(comMusicos[0]).toEqual(jasmine.objectContaining({ equipe: [] }));

    const semMusicos = montarItensRoteiro(escala, ['musicas']).filter(item => item.tipo === 'musica');
    expect(semMusicos[1]).toEqual(jasmine.objectContaining({ equipe: [] }));
    expect(gerarTextoEscala(escala, ['musicas', 'musicos'])).toContain('2. Vitorioso És - Gabriel Guedes\n   Cantor: Larissa · Baixo: Elias');
  });

  it('gera o texto apenas com o conteúdo selecionado', () => {
    const texto = gerarTextoEscala(escala, ['musicas', 'tons', 'observacoes']);

    expect(texto).toContain('Culto Celebração\n30/11/2026 · 18:00\nTemplo');
    expect(texto).toContain('2. Vitorioso És - Gabriel Guedes (Tom: A)');
    expect(texto).not.toContain('ABERTURA');
    expect(texto).toContain('Observações:\nChegar 30 min antes');
    expect(gerarTextoEscala(escala, ['musicas'])).not.toContain('Observações');
  });

  it('interpreta a data do culto no formato dd/MM/yyyy', () => {
    expect(partesDataCulto('30/11/2026')).toEqual(jasmine.objectContaining({ dia: '30', mesNome: 'NOVEMBRO' }));
    expect(partesDataCulto('2026-11-30')).toBeNull();
  });
});
