import { Component, OnInit } from '@angular/core';
import { LanguageService } from 'src/providers';

@Component({
  selector: 'app-tabs',
  templateUrl: './tabs.page.html',
  styleUrls: ['./tabs.page.scss'],
  standalone: false
})
export class TabsPage {

  constructor(public language: LanguageService) { }

}
