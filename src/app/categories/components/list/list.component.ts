import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { ActionSheetController, AlertController, ModalController } from '@ionic/angular';
import { Category } from 'src/models';
import { SQLiteService, LanguageService } from 'src/providers';
import { DetailsComponent } from '../details/details.component';

@Component({
  selector: 'app-list',
  templateUrl: './list.component.html',
  styleUrls: ['./list.component.scss'],
  standalone: false
})
export class ListComponent implements OnInit {
  categories: Category[] = [];
  loading: boolean = false;
  error: boolean = false;

  constructor(private alert: AlertController,
              private actionSheet: ActionSheetController,
              private modalCtrl: ModalController,
              public router: Router,
              private sqlite: SQLiteService,
              public language: LanguageService) { }

  ngOnInit() {
    // Carico gli eventi per la prima volta
    this.load();
  }


  /**
   * Carica le categorie per il periodo di tempo visualizzato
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
      this.categories = await Category.getList(this.sqlite);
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

  async click(category: Category) {
    const actionSheet = await this.actionSheet.create({
      mode: 'ios',
      buttons: [
        {
          text: this.language.get('Edit'),
          role: 'edit',
          handler: () => {
            this.edit(category);
          }
        },
        {
          text: this.language.get('Delete'),
          role: 'destructive',
          handler: () => {
            this.delete(category);
          }
        },
        {
          text: this.language.get('Cancel'),
          role: 'cancel'
        },
      ],
    });

    await actionSheet.present();
  }
 

  /**
   * Apre il modal di aggiunta categoria
   * @returns La categoria aggiunta o null se non è stata confermata
   */
  async add(): Promise<Category | null> {
    return new Promise<Category | null>(
      async (resolve) => {
        // Creo il modal per l'inserimento
        const modal = await this.modalCtrl.create({
          component: DetailsComponent,
          componentProps: {
            /*
            values: {
              date: new Date(this.calendar.date.getTime() + Math.abs(this.calendar.date.getTimezoneOffset() * 60 * 1000)).toISOString()
            }, */
            callback: (category: Category) => {
              // Cerco la categoria nell'array
              const index = this.categories.findIndex(({ id }) => id === category.id);

              if(index === -1)
                // Aggiungo la categoria nell'array
                this.categories.push(category);
              else 
                this.categories[index] = category;
              
              // Serve per costringere le pipe di angular ad aggiornare il valore restituito
              this.categories = this.categories.slice();

              // Termino la promise
              resolve(category);
            }
          }
        });
    
        modal.onDidDismiss().then(
          () => {
            // Termino la promise
            resolve(null);
          }
        );
    
        // Mostro il modal
        await modal.present();
      }
    )
  }

  /**
   * Apre il modal di modifica categoria
   * @param id L'id della categoria da modificare
   * @returns La categoria modificata o null se non è stato confermata alcuna modifica
   */
  async edit({ id }: Category): Promise<Category | null> {
    // Cerco la categoria tra quelle in memoria
    const categoryIndex = this.categories.findIndex((category) => category.id === id);

    // Mi assicuro di averla trovata
    if(categoryIndex === -1)
      throw new Error('Category not loaded');

    // Restituisco la promise
    return new Promise<Category | null>(
      async (resolve) => {
        // Creo il modal di modifica
        const modal = await this.modalCtrl.create({
          component: DetailsComponent,
          componentProps: {
            originalValues: this.categories[categoryIndex],
            callback: (category: Category) => {
              // Aggiorno la spesa
              this.categories[categoryIndex] = category;
              this.categories = this.categories.slice(); // Serve per costringere le pipe di angular ad aggiornare il valore restituito

              // Termino la promise
              resolve(category);
            }
          }
        });
    
        modal.onDidDismiss().then(
          () => {
            // Termino la promise
            resolve(null);
          }
        );
    
        // Mostro il modal
        await modal.present();
      }
    )
  }

  /**
   * Chiede conferma di eliminazione, quindi elimina la categoria
   * @param id L'id della categoria da eliminare
   * @returns True se la categoria è stata eliminata, false altrimenti
   */
  async delete({ id }: Category): Promise<boolean> {
    // Cerco la spesa tra quelle in memoria
    const categoryIndex = this.categories.findIndex((category) => category.id === id);

    // Mi assicuro di averlo trovato
    if(categoryIndex === -1)
      throw new Error('Category not loaded');

    // Restituisco la promise
    return new Promise<boolean>(
      async (resolve) => {
        // Creo l'alert
        const alert = await this.alert.create({
          header: this.language.get('Confirm deletion'),
          message: this.language.get('Are you sure to delete the category?'),
          mode: 'ios',
          buttons: [
            {
              text: this.language.get('No'),
              role: 'dismiss'
            },
            {
              text: this.language.get('Yes'),
              role: 'destructive'
            }
          ],
        });
    
        // Mostro l'alert
        alert.present();

        // Attendo la chiusura dell'alert
        const { role } = await alert.onDidDismiss();
    
        // Se la cancellazione non è stata confermata
        if(role !== 'destructive') {
          resolve(false);
          return;
        }

        // Effettuo la richiesta per eliminare la categoria
        await Category.remove(this.sqlite, id);

        // Rimuovo la categoria tra le categorie caricate
        this.categories.splice(categoryIndex, 1);
        this.categories = this.categories.slice(); // Serve per costringere le pipe di angular ad aggiornare il valore restituito

        // Termino la promise
        resolve(true);
      }
    );
  }
}
