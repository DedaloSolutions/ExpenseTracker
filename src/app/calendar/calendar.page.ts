import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { IonAccordionGroup, IonRouterOutlet } from '@ionic/angular';
import { BackService, LanguageService, SQLiteService } from 'src/providers';
import { CalendarComponent } from './components/calendar/calendar.component';
import { Subscription } from 'rxjs';
import { ListComponent } from './components/list/list.component';
import { Category } from 'src/models';

@Component({
  selector: 'page-calendar',
  templateUrl: './calendar.page.html',
  styleUrls: ['./calendar.page.scss'],
  standalone: false
})
export class CalendarPage implements OnInit, OnDestroy {
  @ViewChild(CalendarComponent) calendar?: CalendarComponent;
  @ViewChild(ListComponent) list?: ListComponent;
  @ViewChild('calendarAccordion') calendarAccordion?: IonAccordionGroup;

  dateSubscription?: Subscription;
  resizeObserver?: ResizeObserver;

  constructor(private routerOutlet: IonRouterOutlet,
              private sqlite: SQLiteService,
              private back: BackService,
              public language: LanguageService) { }

  ngOnInit(): void {
    this.resizeObserver = new ResizeObserver(
      ([ entry ]) => {
        const { width } = entry.contentRect;
    
        if(width > 600) {
          // Visualizzo il calendario
          if(this.calendarAccordion)
            this.calendarAccordion.value = 'calendar';

          // Rimuovo la sottoscrizione per nascondere il calendario al cambio data
          if(this.dateSubscription)
            this.dateSubscription.unsubscribe();
        } else {
          // Nascondo il calendario
          if(this.calendarAccordion)
            this.calendarAccordion.value = undefined;

          // Aggiungo la sottoscrizione per nascondere il calendario al cambio data
          this.dateSubscription = this.calendar?.dateChange.subscribe(
            () => {
              if(this.calendarAccordion)
                this.calendarAccordion.value = undefined;
            }
          )
        }
      }
    );

    this.resizeObserver.observe(document.documentElement);
  }

  ngOnDestroy(): void {
    if(this.resizeObserver)
      this.resizeObserver.disconnect();
  }

  async ionViewWillEnter(): Promise<void> {
    // Aggiorno le categorie
    if(this.list != undefined)
      this.list.categories = await Category.getList(this.sqlite);

    // Imposto l'handler del tasto indietro
    this.back.set({
      handler: async () => {
        // Navigo indietro di una pagina
        const turnedBack = await this.routerOutlet.pop();
      }
    })
  }
  

  refresh(event: { target: { complete: () => void } }) {
    this.calendar?.render();

    if(event != undefined)
      event.target.complete();
  }

  toggleCalendar() {
    if(window.innerWidth > 600)
      return;

    if(this.calendarAccordion)
      this.calendarAccordion.value = (this.calendarAccordion.value === 'calendar') ? undefined : 'calendar'
  }

}
