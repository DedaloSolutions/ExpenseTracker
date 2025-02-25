import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'hasEvents',
  standalone: false
})
export class HasEventsPipe implements PipeTransform {

  transform(date: Date, expenses?: Array<{ date: Date }>): boolean {
    return expenses != undefined && expenses.some(
      (expense) => {
        return expense.date.getFullYear() === date.getFullYear() &&
               expense.date.getMonth() === date.getMonth() &&
               expense.date.getDate() === date.getDate();
      }
    )
  }

}
