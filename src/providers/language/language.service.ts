import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Setting } from '../../models';
import { SQLiteService } from '../sqlite/sqlite.service';

interface Dictionary {
  [str: string]: string
}

@Injectable({
  providedIn: 'root'
})
export class LanguageService {
  private dict!: { [key: string]: Dictionary };
  private _selectedLanguage!: string;

  constructor(private httpClient: HttpClient,
              private sqlite: SQLiteService) { }

  initialize = async () => {
    if(this.dict != undefined)
      return;
    
    // Carico il dizionario
    this.dict = await new Promise(
      (resolve, reject) => {
        this.httpClient.get('assets/dict.json', { responseType: 'json' }).subscribe({
          next: (value) => resolve(value as any),
          error: (error) => reject(error)
        });
      }
    );

    // Ottengo il linguaggio selezionato
    const selectedLanguage: string | null = (await Setting.get<string>(this.sqlite, 'language', 'cast')).value;
    this._selectedLanguage = (selectedLanguage === null) ? Object.keys(this.dict)[0] : selectedLanguage;
  }


  get possibleLanguages() {
    return Object.keys(this.dict);
  }

  get selectedLanguage() {
    return this._selectedLanguage;
  }

  set selectedLanguage(value: string) {
    new Setting('language', this._selectedLanguage).set(this.sqlite);
    this._selectedLanguage = value;
  }


  public get(str: string) {
    return this.dict[this._selectedLanguage][str] === undefined ? str : this.dict[this._selectedLanguage][str];
  }
}
