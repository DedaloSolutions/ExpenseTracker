import { NgModule } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { CalendarPageRoutingModule } from './calendar-routing.module';

import { CalendarPage } from './calendar.page';


import { CalendarComponent } from './components/calendar/calendar.component';
import { ListComponent } from './components/list/list.component';
import { DetailsComponent } from './components/details/details.component';

import { HasEventsPipe } from './pipes/has-events/has-events.pipe';
import { RepeatPipe } from './pipes/repeat/repeat.pipe';
import { SameDayPipe } from './pipes/same-day/same-day.pipe';
import { GetCategoryNamePipe } from './pipes/get-category-name/get-category-name.pipe';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    CalendarPageRoutingModule
  ],
  declarations: [
    CalendarPage,

    CalendarComponent,
    ListComponent,
    DetailsComponent,

    HasEventsPipe,
    RepeatPipe,
    SameDayPipe,
    GetCategoryNamePipe
  ],
  providers: [
    DatePipe,
  ]
})
export class CalendarPageModule {}
