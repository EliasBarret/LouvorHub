import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { perfisMusica } from '../../guards/perfil.guard';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-bottom-nav',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './bottom-nav.component.html',
  styleUrl: './bottom-nav.component.scss',
})
export class BottomNavComponent {
  private readonly auth = inject(AuthService);

  get podeAcessarMusicas(): boolean {
    const perfil = this.auth.getUsuarioLogado()?.perfil;
    return !!perfil && perfisMusica.includes(perfil);
  }
}
