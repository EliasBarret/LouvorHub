import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PwaUpdateBannerComponent } from './layout/pwa-update-banner/pwa-update-banner.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, PwaUpdateBannerComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  title = 'RecPlay';
}
