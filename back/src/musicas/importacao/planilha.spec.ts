import { FormatoMusica } from '@prisma/client';
import { LinhaLida, planejarImportacao } from './planilha';

const linha = (numero: number, celulas: LinhaLida['celulas']): LinhaLida => ({
  numero,
  celulas,
});
const biblioteca = [
  {
    id: 1,
    titulo: 'Bondade de Deus',
    artista: 'Isaias Saad',
    formato: FormatoMusica.musica,
  },
  {
    id: 2,
    titulo: 'Jeová Jireh',
    artista: 'Aline Barros',
    formato: FormatoMusica.musica,
  },
];

describe('planejarImportacao', () => {
  it('agrupa as versões da mesma música e normaliza tom e momentos', () => {
    const { musicas, resultados } = planejarImportacao(
      [
        linha(2, {
          titulo: 'Lugar Secreto',
          artista: 'Gabriela Rocha',
          tom: 'bb',
          momentos: 'adoração; Apelo',
        }),
        linha(3, {
          titulo: 'lugar secreto',
          artista: 'Gabriela Rocha',
          versao: 'Tom da Ana',
          principal: 'sim',
          tom: 'G',
        }),
      ],
      biblioteca,
    );
    expect(resultados.map((r) => r.status)).toEqual(['ok', 'ok']);
    expect(musicas).toHaveLength(1);
    expect(musicas[0].versoes).toMatchObject([
      {
        nome: 'Original',
        principal: false,
        tom: 'A#',
        tipos: ['Adoracao', 'Apelo'],
      },
      { nome: 'Tom da Ana', principal: true, tom: 'G' },
    ]);
  });

  it('resolve um medley de 4 partes (com repetição) na biblioteca e na própria planilha', () => {
    // "Lugar Secreto" existe na biblioteca (outro artista) e na planilha: vale a da planilha.
    const { musicas, resultados } = planejarImportacao(
      [
        linha(2, { titulo: 'Lugar Secreto', artista: 'Gabriela Rocha' }),
        linha(3, {
          partes:
            'Bondade de Deus; Jeova Jireh; Lugar Secreto; Bondade de Deus',
          artista: 'Ministério',
        }),
      ],
      [
        ...biblioteca,
        {
          id: 3,
          titulo: 'Lugar Secreto',
          artista: 'Outro Ministério',
          formato: FormatoMusica.musica,
        },
      ],
    );
    expect(resultados.every((r) => r.status === 'ok')).toBe(true);
    const medley = musicas.find((m) => m.formato === FormatoMusica.medley)!;
    expect(medley.titulo).toBe('Bondade de Deus + Jeova Jireh + Lugar Secreto');
    expect(medley.partes).toEqual([
      { biblioteca: 1 },
      { biblioteca: 2 },
      { planilha: 0 },
      { biblioteca: 1 },
    ]);
  });

  it('pula duplicadas e aponta parte inexistente e tom inválido', () => {
    const { musicas, resultados } = planejarImportacao(
      [
        linha(2, { titulo: 'Bondade de Deus', artista: 'isaías saad' }),
        linha(3, {
          titulo: 'Medley',
          formato: 'medley',
          partes: 'Bondade de Deus; Música Que Não Existe',
        }),
        linha(4, { titulo: 'Outra', tom: 'H' }),
      ],
      biblioteca,
    );
    expect(musicas).toHaveLength(0);
    expect(resultados[0]).toMatchObject({ status: 'duplicada', musicaId: 1 });
    expect(resultados[1].status).toBe('erro');
    expect(resultados[1].mensagem).toContain(
      '"Música Que Não Existe" não está na biblioteca',
    );
    expect(resultados[2]).toMatchObject({ status: 'erro' });
    expect(resultados[2].mensagem).toContain('Tom "H"');
  });
});
