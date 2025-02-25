import { Pipe, PipeTransform } from '@angular/core';
import { Category } from 'src/models';

@Pipe({
  name: 'getCategoryName',
  standalone: false
})
export class GetCategoryNamePipe implements PipeTransform {

  transform(categoryId: number, categories: Category[]): string | undefined {
    return categories.find(({ id }) => id === categoryId)?.name;
  }

}
