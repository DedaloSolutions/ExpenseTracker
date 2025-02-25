import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TotalsPage } from './totals.page';

describe('TotalsPage', () => {
  let component: TotalsPage;
  let fixture: ComponentFixture<TotalsPage>;

  beforeEach(() => {
    fixture = TestBed.createComponent(TotalsPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
