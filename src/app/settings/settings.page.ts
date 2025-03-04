import { Component, OnInit } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Directory, DownloadFileResult, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { AlertController, Platform, ToastController } from '@ionic/angular';
import { LanguageService, SQLiteService } from 'src/providers';

@Component({
  selector: 'app-settings',
  templateUrl: './settings.page.html',
  styleUrls: ['./settings.page.scss'],
  standalone: false
})
export class SettingsPage {

  constructor(private toast: ToastController,
              private alert: AlertController,
              private platform: Platform,
              public language: LanguageService,
              private sqlite: SQLiteService) { }

  /**
   * Creo un dump JSON e lo scarica come file
   */
  async download() {
    return new Promise<void>(
      async (resolve) => {
        // Ottengo i dati dal database
        const { values: categories } = await this.sqlite.query('SELECT * FROM category', []);
        const { values: expenses } = await this.sqlite.query('SELECT * FROM expense', []);

        // Creo il blob
        const jsonString = JSON.stringify({ categories, expenses }, null, 4);

        if(Capacitor.isNativePlatform()) {
          // Salvo il file
          const { uri } = await Filesystem.writeFile({
            data: jsonString,
            directory: Directory.Cache,
            path: 'dump.json',
            encoding: Encoding.UTF8
          })

          // Condivido il file
          await Share.share({
            dialogTitle: 'Condividi il backup',
            url: uri
          });
        } else {
          // Creo il blob
          const blob = new Blob([jsonString], { type: 'application/json' });
          const url = URL.createObjectURL(blob);

          // Creo il link di download
          const a = document.createElement('a');
          a.href = url;
          a.download = 'dump.json';

          // Simulo il click sul link
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);

          // Elimino il blob
          URL.revokeObjectURL(url);

          // Termino la promise
          resolve();
        }
      }
    )
  }

  /**
   * Richiamata alla selezione del file
   * @param event L'evento dell'input file al cambio del file selezionato
   */
  async upload(event: Event) {
    return new Promise<void>(
      async (resolve, reject) => {
        // Ottengo il file input
        const input = event.target as HTMLInputElement;

        // Verifico che almeno un file sia stato selezionato
        if(!input.files || input.files.length === 0)
          return resolve();


        // Creo un'alert per chiedere conferma
        const alert = await this.alert.create({
          message: this.language.get('Are you sure you want to continue? The database will reset with the new data.'),
          mode: 'ios',
          buttons: [
            {
              role: 'cancel',
              text: this.language.get('Cancel')
            },
            {
              text: this.language.get('Continue'),
              role: 'destructive'
            }
          ]
        });

        // Mostro l'alert
        alert.present();

        // Verifico se l'utente ha confermato
        const { role } = await alert.onDidDismiss();

        if(role !== 'destructive')
          return resolve();


        // Ottengo il file
        const file = input.files[0];

        // Inizializzo il lettore per il file
        const reader = new FileReader();

        // Inserisco l'handler per gestire il file, una volta letta
        reader.onload = async () => {
            try {
              const { expenses, categories } = JSON.parse(reader.result as string) as {
                expenses: Array<{ id: number, date: string, price: number, notes: string, categoryId: number }>,
                categories: Array<{ id: number, name: string }>
              }

              // Elimino tutti i dati
              await this.sqlite.run('DELETE FROM category');
              await this.sqlite.run('DELETE FROM expense');

              // Inserisco i dati dal dump
              for (const category of categories)
                  await this.sqlite.run(
                      'INSERT OR IGNORE INTO category (id, name) VALUES (?, ?)',
                      [ category.id, category.name ]
                  );

              for (const expense of expenses)
                  await this.sqlite.run(
                      'INSERT OR IGNORE INTO expense (id, date, price, notes, categoryId) VALUES (?, ?, ?, ?, ?)',
                      [ expense.id, expense.date, expense.price, expense.notes, expense.categoryId ]
                  );


              // Mostro un toast di successo
              const toast = await this.toast.create({
                message: this.language.get('Database imported successfully'),
                mode: 'ios',
                color: 'success',
                duration: 1500
              });

              await toast.present();

              // Termino la promise
              resolve();
            } catch (exception) {
              // Mostro un toast di errore
              const toast = await this.toast.create({
                message: this.language.get('Error during the database import'),
                mode: 'ios',
                color: 'danger',
                duration: 1500
              });

              await toast.present();

              // Sollevo un'errore nella promise
              reject(exception);
            }
        };

        // Leggo il file
        reader.readAsText(file);
      }
    )  
  }
}
