import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'repeat',
  standalone: false
})
export class RepeatPipe implements PipeTransform {

  transform<T>(value: T, length: number): T[] {
    const result: T[] = [];

    for(let i=0; i<length; i++)
      result.push(value);

    return result;
  }

}
