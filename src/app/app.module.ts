import { inject, LOCALE_ID, NgModule, provideAppInitializer } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { RouteReuseStrategy } from '@angular/router';

import { IonicModule, IonicRouteStrategy } from '@ionic/angular';

import { AppComponent } from './app.component';
import { AppRoutingModule } from './app-routing.module';

import { SQLiteService, LanguageService } from 'src/providers';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';

import { registerLocaleData } from '@angular/common';
import localeIt from '@angular/common/locales/it';

registerLocaleData(localeIt);

@NgModule({
  declarations: [AppComponent],
  imports: [BrowserModule, IonicModule.forRoot(), AppRoutingModule],
  providers: [
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    { provide: LOCALE_ID, useValue: 'it' },
    provideHttpClient(withInterceptorsFromDi()),
    provideAppInitializer(
      async () => {
        const sqlite = inject(SQLiteService);
        const language = inject(LanguageService);

        // Inizializzo il database
        await sqlite.initialize();

        // Carico il dizionario
        await language.initialize();

        
        (window as any).sqlite = sqlite;
      }
    )
  ],
  bootstrap: [AppComponent],
})
export class AppModule {}
