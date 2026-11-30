import { ApplicationConfig, inject, isDevMode, provideAppInitializer, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideServiceWorker } from '@angular/service-worker';

import { routes } from './app.routes';
import { authInterceptor } from './interceptors/auth.interceptor';
import { PwaInstallService } from './services/pwa-install.service';
import { PwaUpdateService } from './services/pwa-update.service';
import { PushNotificationService } from './services/push-notification.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      // O polling de notificações mantém a aplicação "instável" (zone.js); sem um limite curto o
      // service worker só seria registrado depois de 30 s.
      registrationStrategy: 'registerWhenStable:5000',
    }),
    // Instanciado no bootstrap para não perder o evento `beforeinstallprompt`.
    provideAppInitializer(() => {
      inject(PwaInstallService);
      inject(PwaUpdateService).iniciar();
      inject(PushNotificationService).iniciar();
    }),
  ],
};
