import { AfterViewInit, Component, Input, OnInit, ViewChild } from '@angular/core';
import { IonBackButton, AlertController, ModalController, ToastController } from '@ionic/angular';
import { BackService, LanguageService, SQLiteService } from 'src/providers';
import Category from '../../../../models/category.model';
import { Expense } from 'src/models';

@Component({
  selector: 'app-details',
  templateUrl: './details.component.html',
  styleUrls: ['./details.component.scss'],
  standalone: false
})
export class DetailsComponent  implements OnInit, AfterViewInit {
  @ViewChild(IonBackButton) backBtn?: IonBackButton;

  @Input() callback?: (item: Expense) => void;
  protected edit: boolean = false;
  
  @Input() protected originalValues?: Expense;
  @Input() protected values: { [K in keyof Expense]?: Expense[K] } = { };
  protected touched: { [K in keyof Expense]?: boolean } = { };
  protected error: { [K in keyof Expense]?: string } = { };

  protected categories: Category[] = [];


  constructor(private alert: AlertController,
              private modalCtrl: ModalController,
              private toast: ToastController,
              private back: BackService,
              private sqlite: SQLiteService,
              public language: LanguageService) { }

  async ngOnInit() {
    // Carico le categorie
    this.categories = await Category.getList(this.sqlite);

    // Se è una modifica
    if(this.originalValues != undefined)
      // Clono i dati sui dati correnti
      this.values = JSON.parse(JSON.stringify(this.originalValues));
  }

  ngAfterViewInit() {
    this.back.set({
      btn: this.backBtn,
      handler: async () => {
        // Creo una promise per indicare se l'uscita del modal è confermata o meno
        const confirmed = await new Promise<boolean>(
          async (resolve) => {
            // Se il form non è in modalità modifica OPPURE non è stato modificato
            if((!this.add && !this.edit) || !this.isDirty) {
              // Do l'uscita per scontata
              resolve(true);

              // Esco dalla funzione
              return;
            }

            // Creo un'alert per chiedere conferma
            const alert = await this.alert.create({
              message: this.language.get('Are you sure to exit without saving?'),
              mode: 'ios',
              buttons: [
                {
                  text: this.language.get('Stay'),
                  handler: () => resolve(false)
                },
                {
                  text: this.language.get('Exit'),
                  role: 'destructive',
                  handler: () => resolve(true)
                }
              ]
            });

            // Mostro l'alert
            await alert.present();
          }
        )

        // Se l'uscita è confermata
        if(confirmed)
          this.modalCtrl.dismiss();
      }
    });
  }


  get add(): boolean {
    return this.originalValues === undefined;
  }

  get isTouched(): boolean {
    return Object.keys(this.touched).some((propertyKey) => this.touched[propertyKey as keyof Expense]);
  }

  get isDirty(): boolean {
    return JSON.stringify(this.values) !== JSON.stringify(this.originalValues);
  }


  /**
   * Funzione richiamata alla pressione di un tasto negli input
   * @param event L'evento sollevato
   */
  onKeyDown(event: KeyboardEvent): void {
    // Se il tasto invio è stato premuto
    if(event.key === 'Enter')
      this.submit();
  }

  /**
   * Entra ed esce dalla modalità modifica
   */
  async toggleEdit(): Promise<void> {
    // Se sto uscendo dalla modalità modifica
    if(this.edit) {
      // Se il form è modificato
      if(this.isDirty) {
        const confirmed = await new Promise<boolean>(
          async (resolve) => {
             // Creo un'alert per chiedere conferma
             const alert = await this.alert.create({
              message: this.language.get('Are you sure to exit without saving?'),
              mode: 'ios',
              buttons: [
                {
                  text: this.language.get('Stay'),
                  handler: () => resolve(false)
                },
                {
                  text: this.language.get('Exit'),
                  role: 'destructive',
                  handler: () => resolve(true)
                }
              ]
            });

            // Mostro l'alert
            await alert.present();
          }
        )

        if(!confirmed)
          return;
      }

      // Inserisco i dati vecchi
      this.values = JSON.parse(JSON.stringify(this.originalValues));
    }
    
    // Modifico la modalità modifica
    this.edit = !this.edit;
  }

  /**
   * Valida il form
   * @param field Il campo da validare, se non presente, valida tutto il form
   * @returns Un booleano che indica se il form è valido
   */
  validate(field?: keyof Expense): boolean {
    let result: boolean = true;

    // Data
    if(field == undefined || field === 'date') {
      // Estrapolo il valore corrente
      const { date } = this.values;

      // Elimino l'errore
      delete this.error.date;

      // Lo considero come "toccato"
      this.touched.date = true;

      // Controllo che sia valido
      if(date == undefined || Number.isNaN(new Date(date).getTime())) {
        this.error.date = this.language.get('Insert the date');
        result = false;
      }
    }

    // Prezzo
    if(field == undefined || field === 'price') {
      // Estrapolo il valore corrente
      const { price } = this.values;

      // Elimino l'errore
      delete this.error.price;

      // Lo considero come "toccato"
      this.touched.price = true;

      // Controllo che sia valido
      if(price === undefined || price === null) {
        this.error.price = this.language.get('Insert the price');
        result = false;
      } else if(Number.isNaN(price) || price < 0) {
        this.error.price = this.language.get('Insert a valid price');
        result = false;
      }
    }

    // Categoria
    if(field == undefined || field === 'categoryId') {
      // Estrapolo il valore corrente
      const { categoryId } = this.values;

      // Elimino l'errore
      delete this.error.categoryId;

      // Lo considero come "toccato"
      this.touched.categoryId = true;

      // Controllo che sia valido
      if(categoryId == undefined) {
        this.error.categoryId = this.language.get('Select a category');
        result = false;
      }
    }
    
    return result;
  }

  /**
   * Salva le modifiche
   */
  submit = async (): Promise<void> => {
    // Mi assicuro di essere in modalità modifica o aggiunta
    if(!this.edit && !this.add)
      return;

    // Valido il form
    if(!this.validate())
      return;

    const body = {
      date: new Date(this.values.date!),
      price: this.values.price!,
      note: this.values.note || '',
      categoryId: this.values.categoryId!
    }

    // Creo una variabile di supporto per mantenere in memoria se si tratta di un'aggiunta
    const add = this.add;

    // Procedo ad aggiornare la spesa
    let expense: Expense;

    if(this.add)
      expense = await Expense.add(this.sqlite, body);
    else
      expense = await Expense.edit(this.sqlite, this.originalValues!.id, body);
    
    // Aggiorno i dati
    this.originalValues = JSON.parse(JSON.stringify(this.values));

    // Se presente, richiamo il callback
    if(this.callback)
      this.callback(expense);

    // Torno alla modalità visualizzazione
    if(this.edit)
      this.toggleEdit();

    // Mostro un toast di conferma
    const toast = await this.toast.create({
      message: this.language.get('Saved successfully'),
      duration: 1500,
      color: 'success'
    });

    await toast.present();

    // Se sono in modalità aggiunta
    if(add)
      // Chiudo il modal
      this.modalCtrl.dismiss();
  }
}
