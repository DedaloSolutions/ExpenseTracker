import { Component, NgZone, OnInit } from '@angular/core';
import { ActionSheetController } from '@ionic/angular';
import { Total } from 'src/models';
import { LanguageService, SQLiteService } from 'src/providers';

@Component({
  selector: 'app-totals',
  templateUrl: './totals.page.html',
  styleUrls: ['./totals.page.scss'],
  standalone: false
})
export class TotalsPage {
  totals: Total[] = [];
  loading: boolean = false;
  error: boolean = false;

  year: number = new Date().getFullYear();
  months: string[] = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'Yearly'];
  monthIndex: number = new Date().getMonth();

  constructor(private actionSheet: ActionSheetController,
              private sqlite: SQLiteService,
              public language: LanguageService) { }

  ionViewWillEnter() {
    this.load();
  }


  /**
   * Carica i totali per il periodo di tempo visualizzato
   */
  load = async (): Promise<void> => {
    // Dichiaro la variabile che conterrà il timeout per il caricamento
    let timeout: any = undefined;
        
    try {
      // Aggiorno la flag di errore
      this.error = false;
      
      // Avvio il timeout
      timeout = setTimeout(
        () => {
          // Reimposto il caricamento
          this.loading = true;

          // Rimuovo il timeout
          timeout = undefined;
        },
      200);

      // Carico le spese
      this.totals = await Total.getList(this.sqlite, this.year, this.monthIndex);
    } catch (exception) {
      // Aggiorno la flag di errore
      this.error = true;
    } finally {
      // Se il timeout è presente, lo rimuovo
      if(timeout != undefined)
        clearTimeout(timeout);

      // Aggiorno la flag di caricamento
      this.loading = false;
    }
  }

  /**
   * Seleziona il mese
   */
  async selectMonth(): Promise<void> {
    // Creo l'action sheet
    const actionSheet = await this.actionSheet.create({
      mode: 'ios',
      buttons: this.months.map(
        (month, index) => ({
          text: this.language.get(month),
          handler: () => {
            // Imposto l'indice del mese selezionato
            this.monthIndex = index;

            // Carico la lista
            this.load();
          }
        })
      )
    });

    // Mostro l'action sheet
    actionSheet.present();
  }

  /**
   * Ottiene il totale di tutte la categorie visualizzate
   */
  get total(): number {
    return this.totals.reduce((prev, curr) => prev + curr.price, 0);
  }

}
