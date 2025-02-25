import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { ActionSheetController, AlertController, ModalController } from '@ionic/angular';
import { Subscription } from 'rxjs';
import { LanguageService, SQLiteService } from 'src/providers';
import { CalendarComponent } from '../calendar/calendar.component';
import { DetailsComponent } from '../details/details.component';
import { Category, Expense } from 'src/models';

@Component({
  selector: 'app-list',
  templateUrl: './list.component.html',
  styleUrls: ['./list.component.scss'],
  standalone: false
})
export class ListComponent implements OnInit, OnDestroy {
  @Input({ required: true }) calendar!: CalendarComponent;
  dateSubscription?: Subscription;

  categories: Category[] = [];

  expenses: Expense[] = [];
  loading: boolean = false;
  error: boolean = false;

  constructor(private alert: AlertController,
              private actionSheet: ActionSheetController,
              private modalCtrl: ModalController,
              public router: Router,
              private sqlite: SQLiteService,
              public language: LanguageService) { }

  async ngOnInit() {
    // Carico le categorie
    this.categories = await Category.getList(this.sqlite);

    // Sottoscrivo la ricarica ad ogni cambio di data del calendario
    this.dateSubscription = this.calendar.dateChange.subscribe(this.load);

    // Carico gli eventi per la prima volta
    this.load();
  }

  ngOnDestroy() {
    this.dateSubscription?.unsubscribe();
  }


  /**
   * Restituisce le spese nella giornata selezionata
   */
  get todayExpenses(): Expense[] {
    const date = this.calendar.date;

    return this.expenses.filter(
      (event) => {
        return event.date.getFullYear() === date.getFullYear() &&
               event.date.getMonth() === date.getMonth() &&
               event.date.getDate() === date.getDate();
      }
    )
  }


  /**
   * Carica le spese per il periodo di tempo visualizzato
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
      this.expenses = await Expense.getList(this.sqlite, { start: this.calendar.start, end: this.calendar.end });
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
   * Apre il menu contestuale di una spesa
   * @param expense La spesa in questione
   */
  async click(expense: Expense) {
    const actionSheet = await this.actionSheet.create({
      mode: 'ios',
      buttons: [
        {
          text: this.language.get('Edit'),
          role: 'edit',
          handler: () => {
            this.edit(expense);
          }
        },
        {
          text: this.language.get('Delete'),
          role: 'destructive',
          handler: () => {
            this.delete(expense);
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
   * Apre il modal di aggiunta spesa
   * @returns La spesa aggiunta o null se non è stato confermato
   */
  async add(): Promise<Expense | null> {
    return new Promise<Expense | null>(
      async (resolve) => {
        // Creo il modal per l'inserimento
        const modal = await this.modalCtrl.create({
          component: DetailsComponent,
          componentProps: {
            values: {
              date: new Date(this.calendar.date.getTime() + Math.abs(this.calendar.date.getTimezoneOffset() * 60 * 1000)).toISOString()
            },
            callback: (expense: Expense) => {
              // Cerco la spesa nel calendario
              const index = this.expenses.findIndex(({ id }) => id === expense.id);

              if(index === -1)
                // Aggiungo la spesa al calendario
                this.expenses.push(expense);
              else 
                this.expenses[index] = expense;
              
              // Serve per costringere le pipe di angular ad aggiornare il valore restituito
              this.expenses = this.expenses.slice();

              // Termino la promise
              resolve(expense);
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
   * Apre il modal di modifica spesa
   * @param id L'id della spesa da modificare
   * @returns La spesa modificata o null se non è stato confermata alcuna modifica
   */
  async edit({ id }: Expense): Promise<Expense | null> {
    // Cerco la spesa tra quelle in memoria
    const expenseIndex = this.expenses.findIndex((expense) => expense.id === id);

    // Mi assicuro di averlo trovato
    if(expenseIndex === -1)
      throw new Error('Expense not loaded');

    // Restituisco la promise
    return new Promise<Expense | null>(
      async (resolve) => {
        // Creo il modal di modifica
        const modal = await this.modalCtrl.create({
          component: DetailsComponent,
          componentProps: {
            originalValues: this.expenses[expenseIndex],
            callback: (expense: Expense) => {
              // Aggiorno la spesa
              this.expenses[expenseIndex] = expense;
              this.expenses = this.expenses.slice(); // Serve per costringere le pipe di angular ad aggiornare il valore restituito

              // Termino la promise
              resolve(expense);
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
   * Chiede conferma di eliminazione, quindi elimina la spesa
   * @param id L'id della spesa da eliminare
   * @returns True se la spesa è stata eliminata, false altrimenti
   */
  async delete({ id }: Expense): Promise<boolean> {
    // Cerco la spesa tra quelle in memoria
    const expenseIndex = this.expenses.findIndex((expense) => expense.id === id);

    // Mi assicuro di averlo trovato
    if(expenseIndex === -1)
      throw new Error('Expense not loaded');

    // Restituisco la promise
    return new Promise<boolean>(
      async (resolve) => {
        // Creo l'alert
        const alert = await this.alert.create({
          header: this.language.get('Confirm deletion'),
          message: this.language.get('Are you sure to delete the expense?'),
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

        // Effettuo la richiesta per eliminare la spesa
        await Expense.remove(this.sqlite, id);

        // Rimuovo la spesa tra le spese caricate
        this.expenses.splice(expenseIndex, 1);
        this.expenses = this.expenses.slice(); // Serve per costringere le pipe di angular ad aggiornare il valore restituito

        // Termino la promise
        resolve(true);
      }
    );
  }
}
