import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'sameDay',
  standalone: false
})
export class SameDayPipe implements PipeTransform {

  transform(timestamp1: Date | number, timestamp2: Date | number): boolean {
    let date1 = new Date(timestamp1);
    let date2 = new Date(timestamp2);

    return date1.getDate() == date2.getDate() &&
           date1.getMonth() == date2.getMonth() &&
           date1.getFullYear() == date2.getFullYear();
  }

}
