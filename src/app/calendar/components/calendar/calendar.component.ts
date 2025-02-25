import { Component, EventEmitter, Input, OnChanges, OnInit, Output, SimpleChanges } from '@angular/core';
import { LanguageService } from 'src/providers';
import { ListComponent } from '../list/list.component';

@Component({
  selector: 'app-calendar',
  templateUrl: './calendar.component.html',
  styleUrls: ['./calendar.component.scss'],
  standalone: false
})
export class CalendarComponent implements OnInit, OnChanges {
  @Input() expenseList?: ListComponent;

  _date: Date = new Date();
  @Output() dateChange: EventEmitter<Date> = new EventEmitter();

  refresh: EventEmitter<void> = new EventEmitter();

  readonly daysOfWeek: string[] = [ this.language.get('Mon'), this.language.get('Tue'), this.language.get('Wed'), this.language.get('Thu'), this.language.get('Fri'), this.language.get('Sat'), this.language.get('Sun') ];
  readonly monthNames: string[] = [ this.language.get("January"), this.language.get("February"), this.language.get("March"), this.language.get("April"), this.language.get("May"), this.language.get("June"), this.language.get("July"), this.language.get("August"), this.language.get("September"), this.language.get("October"), this.language.get("November"), this.language.get("December") ];
  readonly today: Date = new Date();

  days: Array<{ type: 'before' | 'in' | 'after', date: Date }> = [];
  loading: boolean = false;
  error: any;



  constructor(public language: LanguageService) { }

  ngOnInit(): void {
    this.render();
  }

  ngOnChanges(changes: SimpleChanges): void {
    // Se la data è modificata, e non è la prima modifica
    if(changes['date'] != undefined)
      // Inizializzo la visualizzazione della data corrente
      this.render();
  }


  /**
   * Ottiene la data selezionata
   */
  @Input()
  get date(): Date {
    return new Date(this._date);
  }

  /**
   * Imposta la data selezionata e aggiorna la visualizzazione
   */
  set date(value: Date) {
    // Se è una data in un mese diverso
    const needRefresh = this._date.getMonth() !== value.getMonth();
    
    // Aggiorno la data selezionata
    this._date = value;
   
    if(needRefresh) {
      // Sollevo l'evento di refresh
      this.refresh.emit();
      
      // Aggiorno la visualizzazione
      this.render();
    } else
      // Sollevo l'evento per la nuova data
      this.dateChange.emit(new Date(this._date));
  }


  /**
   * Ottiene il lunedi precedente all'inizio del mese rispetto alla data corrente
   */
  get start(): Date {
    // Ottengo l'inizio del mese della data corrente
    const firstDayOfMonth: Date = new Date(this._date.getFullYear(), this._date.getMonth(), 1, 0, 0, 0, 0);

    // Calcolo quanti giorni trascorrono dal lunedì precedente
    const daysToMonday: number = (firstDayOfMonth.getDay() + 6) % 7;

    // Ottengo la data del lunedì precedente
    const mondayBeforeFirstDay: Date = new Date(firstDayOfMonth);
    mondayBeforeFirstDay.setDate(firstDayOfMonth.getDate() - daysToMonday);

    // Restituisco la data
    return mondayBeforeFirstDay;
  }

  /**
   * Ottiene la domenica successiva alla fine del mese rispetto alla data corrente
   */
  get end(): Date {
    // Ottengo la fine del mese nella data corrente
    const lastDayOfMonth = new Date(this._date.getFullYear(), this._date.getMonth() + 1, 0, 23, 59, 59, 999);

    // Calcolo quanti giorni trascorrono dalla domenica successiva
    const daysToSunday = (7 - lastDayOfMonth.getDay()) % 7;

    // Ottengo la data della domenica successiva
    const nextSundayAfterEndOfMonth = new Date(lastDayOfMonth);
    nextSundayAfterEndOfMonth.setDate(lastDayOfMonth.getDate() + daysToSunday);

    // Restituisco la data
    return nextSundayAfterEndOfMonth;
  }


  /**
   * Ottiene il titolo del calendario
   */
  get title(): string {
    return this.monthNames[this._date.getMonth()] + ' ' + this._date.getFullYear();
  }

  get longTitle(): string {
    return ((this._date.getDate() < 10 ? '0' : '') + this._date.getDate()) + ' ' + this.monthNames[this._date.getMonth()] + ' ' + this._date.getFullYear();
  }


  /**
   * Aggiorna la data selezionata
   * @param newDate La nuova data selezionata; se null, aggiorna la pagina senza modificare la data
   */
  render(): void {
    // Pulisco l'array di giorni
    this.days = [];

    // A partire dall'inizio del calendario
    let currentDate = new Date(this.start);

    // Popolo nuovamente gli array
    while (currentDate <= this.end) {
      this.days.push({
        date: new Date(currentDate),
        type: (currentDate.getMonth() < this._date.getMonth()) ? 'before' : ((currentDate.getMonth() === this._date.getMonth()) ? 'in' : 'after')
      });

      currentDate.setDate(currentDate.getDate() + 1);
    }
    
    // Sollevo l'evento per la nuova data
    this.dateChange.emit(new Date(this._date));
  }

  /**
   * Naviga al mese precedente
   */
  goToPreviousMonth() {
    const previousMonth = new Date(this._date.getFullYear(), this._date.getMonth(), this._date.getDate());
    previousMonth.setMonth(previousMonth.getMonth() - 1);
    this.date = previousMonth;
  }

  /**
   * Naviga al mese successivo
   */
  goToNextMonth() {
    const nextMonth = new Date(this._date.getFullYear(), this._date.getMonth(), this._date.getDate());
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    this.date = nextMonth;
  }

}