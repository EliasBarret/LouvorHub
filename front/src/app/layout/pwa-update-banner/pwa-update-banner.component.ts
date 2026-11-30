import { Component, inject } from '@angular/core';
import { PwaUpdateService } from '../../services/pwa-update.service';

@Component({
  selector: 'app-pwa-update-banner',
  imports: [],
  templateUrl: './pwa-update-banner.component.html',
  styleUrl: './pwa-update-banner.component.scss',
})
export class PwaUpdateBannerComponent {
  readonly pwaUpdate = inject(PwaUpdateService);
}
