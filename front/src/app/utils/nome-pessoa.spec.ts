import { iniciaisDoNome, primeiroNomeDe } from './nome-pessoa';

describe('nome da pessoa', () => {
  it('usa a primeira letra do primeiro e do último nome nas iniciais e extrai o primeiro nome', () => {
    expect(iniciaisDoNome('Larissa Souza')).toBe('LS');
    expect(iniciaisDoNome('  maria da silva  ')).toBe('MS');
    expect(iniciaisDoNome('Elias')).toBe('E');
    expect(iniciaisDoNome('   ')).toBe('');
    expect(primeiroNomeDe(' Larissa Souza')).toBe('Larissa');
  });
});
