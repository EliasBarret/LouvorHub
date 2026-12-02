import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { IgrejaService } from '../../services/igreja.service';
import { MockApiService } from '../../services/mock-api.service';
import { TiposCultoService } from '../../services/tipos-culto.service';
import { botao, musicaDe, resposta } from '../nova-escala/etapas/store-de-teste';
import { CadastroRepertorioComponent } from './cadastro-repertorio.component';

describe('CadastroRepertorioComponent', () => {
  it('cadastra na biblioteca e adiciona ao bloco escolhido sem enviar o formulário da escala', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: TiposCultoService, useValue: { getAll: () => resposta([]) } },
        { provide: IgrejaService, useValue: { getIgrejasByUsuarioId: () => resposta([]) } },
        { provide: MockApiService, useValue: {
          getTags: () => resposta([]), getUsuarioLogado: () => resposta({ id: 1, perfil: 'Ministro' }),
        } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(CadastroRepertorioComponent);
    const raiz: HTMLElement = fixture.nativeElement;
    const pagina = fixture.componentInstance;
    const enviarEscala = spyOn(pagina, 'onSubmit');
    fixture.detectChanges();
    pagina.adicionarBloco('Abertura');
    pagina.adicionarBloco('Solo');
    pagina.blocos[1].buscaMusica = 'Canto novo';
    fixture.detectChanges();
    const seletores = raiz.querySelectorAll<HTMLElement>('.bloco-add-musica');
    botao(seletores[1], 'Cadastrar música').click();
    fixture.detectChanges();

    const [titulo, artista] = raiz.querySelectorAll<HTMLInputElement>('dialog input');
    expect(titulo.value).toBe('Canto novo');
    artista.value = 'Coral';
    botao(raiz, 'Salvar e adicionar').click();
    const post = http.expectOne(req => req.method === 'POST' && req.url.endsWith('/musicas'));
    expect(post.request.body).toEqual({ titulo: 'Canto novo', artista: 'Coral', observacoes: '', tagIds: [] });
    post.flush({ data: musicaDe(42, { titulo: 'Canto novo', artista: 'Coral' }) });
    fixture.detectChanges();
    expect(pagina.blocos.map(bloco => bloco.musicas.map(item => item.musica.id))).toEqual([[], [42]]);
    expect(raiz.querySelector('dialog')).toBeNull();
    expect(enviarEscala).not.toHaveBeenCalled();
    http.verify();
  });
});
