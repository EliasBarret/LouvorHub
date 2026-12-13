import { Repertorio } from '../models';
import {
  FormatoImagem,
  OPCOES_PADRAO,
  gerarTextoEscala,
  incluirPadrao,
  montarEscalaCompartilhada,
  montarItensRoteiro,
  partesDataCulto,
} from './escala-compartilhar';
import { desenharEscala } from './escala-compartilhar-canvas';

const repertorio = {
  id: 1,
  nome: 'Culto Celebração',
  dataCulto: '30/11/2026',
  horario: '18:00',
  localCulto: 'Templo',
  aviso: '  Chegar 30 min antes  ',
  paletaCores: [
    { descricao: 'Camisa', cores: ['#2196F3', '#D81B60'] },
    { descricao: 'Calça', cores: ['#4E342E'] },
  ],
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

  it('mostra quem conduz no lugar do papel, em primeiro', () => {
    const blocos = repertorio.blocos!.map(bloco => ({
      ...bloco,
      musicas: bloco.musicas.map(musica => (musica.id === 11 ? { ...musica, conducao: { id: 6, nome: 'Elias Filho' } } : musica)),
    }));
    const comConducao = montarEscalaCompartilhada({ ...repertorio, blocos });

    const [, segunda] = montarItensRoteiro(comConducao, ['musicas', 'musicos']).filter(item => item.tipo === 'musica');
    expect(segunda).toEqual(jasmine.objectContaining({ equipe: ['Condução: Elias', 'Cantor: Larissa'] }));
  });

  it('gera o texto apenas com o conteúdo selecionado', () => {
    const texto = gerarTextoEscala(escala, ['musicas', 'tons', 'observacoes']);

    expect(texto).toContain('Culto Celebração\n30/11/2026 · 18:00\nTemplo');
    expect(texto).toContain('2. Vitorioso És - Gabriel Guedes (Tom: A)');
    expect(texto).not.toContain('ABERTURA');
    expect(texto).toContain('Observações:\nChegar 30 min antes');
    expect(gerarTextoEscala(escala, ['musicas'])).not.toContain('Observações');
  });

  it('inclui a paleta de cores no texto com o nome de cada cor, só quando pedida', () => {
    expect(escala.paleta.map(item => item.cores.map(cor => cor.nome))).toEqual([['azul', 'rosa'], ['marrom']]);

    const texto = gerarTextoEscala(escala, ['musicas', 'paleta']);
    expect(texto).toContain('Templo\nPaleta: Camisa: azul, rosa · Calça: marrom\n\n1. Rio de vida');
    expect(gerarTextoEscala(escala, ['musicas'])).not.toContain('Paleta');
  });

  it('mostra o hex das cores fora da lista e descarta vestimentas sem cor válida', () => {
    const personalizada = montarEscalaCompartilhada({
      ...repertorio,
      paletaCores: [
        { descricao: ' Camisa ', cores: ['#123abc', 'azul'] },
        { descricao: 'Calça', cores: [] },
        { descricao: '', cores: ['#FFFFFF'] },
      ],
    });

    expect(gerarTextoEscala(personalizada, ['paleta'])).toContain('Paleta: Camisa: #123ABC · branco');
    expect(montarEscalaCompartilhada({ ...repertorio, paletaCores: null }).paleta).toEqual([]);
  });

  it('sugere a paleta por padrão apenas quando a escala tem uma', () => {
    expect(incluirPadrao(escala)).toEqual([...OPCOES_PADRAO.incluir, 'paleta']);
    expect(incluirPadrao(montarEscalaCompartilhada({ ...repertorio, paletaCores: undefined }))).toEqual(OPCOES_PADRAO.incluir);
  });

  it('interpreta a data do culto no formato dd/MM/yyyy', () => {
    expect(partesDataCulto('30/11/2026')).toEqual(jasmine.objectContaining({ dia: '30', mesNome: 'NOVEMBRO' }));
    expect(partesDataCulto('2026-11-30')).toBeNull();
  });

  it('desenha as bolinhas da paleta em todos os formatos, só quando ela é incluída', () => {
    const pixelsAzuis = (canvas: HTMLCanvasElement) => {
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
      let total = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] === 33 && data[i + 1] === 150 && data[i + 2] === 243) total++;
      }
      return total;
    };
    const desenhar = (formato: FormatoImagem, incluir: typeof OPCOES_PADRAO.incluir) => {
      const canvas = document.createElement('canvas');
      desenharEscala(canvas, escala, { ...OPCOES_PADRAO, formato, incluir });
      return canvas;
    };

    for (const formato of ['story', 'quadrado', 'vertical'] as const) {
      expect(pixelsAzuis(desenhar(formato, ['musicas', 'observacoes', 'paleta'])))
        .withContext(`${formato} com paleta`).toBeGreaterThan(300);
      expect(pixelsAzuis(desenhar(formato, ['musicas', 'observacoes'])))
        .withContext(`${formato} sem paleta`).toBe(0);
    }
  });
});
