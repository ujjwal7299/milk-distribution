import { ChangeDetectorRef, Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { debounceTime, Subject, switchMap } from 'rxjs';
import { Customer, CustomerService } from '../../customers/services/customer.service';
import { Payment, PaymentService } from '../services/payment.service';

@Component({
  selector: 'app-payments-page',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    <div class="page-header">
      <div><h1>Payments</h1><p>Record customer payments and track outstanding balances.</p></div>
      <button class="primary" type="button" (click)="openPayment()">+ Add payment</button>
    </div>

    <div class="summary">
      <article><span>Total received</span><strong>₹{{totalPaid / 100 | number:'1.2-2'}}</strong></article>
      <article><span>Total outstanding</span><strong>₹{{totalOutstanding / 100 | number:'1.2-2'}}</strong></article>
    </div>

    <div class="layout">
      <section class="balances">
        <h2>Customer balances</h2>
        <div class="loading" *ngIf="loading">Loading balances…</div>
        <div class="empty" *ngIf="!loading && balances.length === 0">No customer balances.</div>
        <button class="balance-row" type="button" *ngFor="let balance of balances" (click)="selectCustomer(balance.customer_id)">
          <div><strong>{{balance.customer_name}}</strong><span>Paid ₹{{balance.paid_paise / 100 | number:'1.2-2'}}</span></div>
          <strong class="due" *ngIf="balance.outstanding_paise > 0">₹{{balance.outstanding_paise / 100 | number:'1.2-2'}}</strong>
          <strong class="advance" *ngIf="balance.outstanding_paise === 0 && (balance.advance_paise || 0) > 0">Adv ₹{{(balance.advance_paise || 0) / 100 | number:'1.2-2'}}</strong>
          <strong class="settled" *ngIf="balance.outstanding_paise === 0 && !(balance.advance_paise || 0)">₹0.00</strong>
        </button>
      </section>

      <section class="history">
        <div class="history-header">
          <h2>Today's payments</h2>
          <div class="history-filters">
            <button type="button" class="today-btn" *ngIf="dateFilter !== todayDate" (click)="setTodayFilter()">Today</button>
            <input type="date" [value]="dateFilter" (change)="changeDateFilter($event)" aria-label="Filter by payment date">
            <input type="search" placeholder="Search customer or reference" (input)="search($event)">
          </div>
        </div>
        <div class="filter-chip" *ngIf="selectedCustomerId">
          <span>Filtered by selected customer</span>
          <button type="button" (click)="selectCustomer('')">Show all customers</button>
        </div>
        <div class="empty" *ngIf="!loading && payments.length === 0">
          No payments recorded for {{dateFilter}}.
        </div>
        <div class="payment-row" *ngFor="let payment of payments">
          <div><strong>{{payment.customer_name}}</strong><span>{{payment.payment_date}} · {{methodLabel(payment.payment_method)}}</span></div>
          <div class="payment-amount"><strong>₹{{payment.amount | number:'1.2-2'}}</strong><button type="button" (click)="deletePayment(payment)">Delete</button></div>
          <small *ngIf="payment.transaction_reference">Ref: {{payment.transaction_reference}}</small>
        </div>
      </section>
    </div>

    <div class="modal-backdrop" *ngIf="showForm">
      <form class="modal" [formGroup]="form" (ngSubmit)="savePayment()">
        <div class="modal-header"><h2>Record payment</h2><button type="button" (click)="closeForm()">×</button></div>
        <div class="form-grid">
          <label>Customer<select formControlName="customer_id" (change)="updateOutstanding()"><option value="">Select customer</option><option *ngFor="let customer of customers" [value]="customer.id">{{customer.name}} — {{customer.mobile}}</option></select></label>
          <label>Payment amount (₹)<input type="number" min="0.01" step="0.01" formControlName="amount"></label>
          <label>Payment date<input type="date" formControlName="payment_date"></label>
          <label>Payment method<select formControlName="payment_method"><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank_transfer">Bank transfer</option></select></label>
          <label class="full">Transaction reference <small>(optional)</small><input formControlName="transaction_reference" placeholder="UPI / bank reference"></label>
        </div>
        <p class="outstanding" *ngIf="selectedOutstanding >= 0">Outstanding for selected customer: <strong>₹{{selectedOutstanding / 100 | number:'1.2-2'}}</strong></p>
        <p class="form-error" *ngIf="error">{{error}}</p>
        <div class="modal-actions"><button type="button" (click)="closeForm()">Cancel</button><button class="primary" type="submit" [disabled]="form.invalid || saving">{{saving ? 'Saving…' : 'Save payment'}}</button></div>
      </form>
    </div>`,
  styles: [
    `.page-header{display:flex;justify-content:space-between;align-items:center}.page-header h1{margin:0;letter-spacing:-0.015em}.page-header p{color:var(--muted);margin:6px 0 0}.primary{border:0;border-radius:10px;background:var(--brand);color:white;padding:11px 16px;font-weight:700;cursor:pointer}`,
    `.summary{display:grid;grid-template-columns:repeat(2,minmax(180px,1fr));gap:14px;margin:18px 0}.summary article{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:18px;display:grid;box-shadow:var(--shadow-sm)}.summary span{color:var(--muted);font-size:13px;font-weight:550}.summary strong{font-size:26px;margin-top:8px}`,
    `.layout{display:grid;grid-template-columns:320px 1fr;gap:16px}.balances,.history{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:18px;box-shadow:var(--shadow-sm)}.balances h2,.history h2{margin-top:0}`,
    `.balance-row{width:100%;display:flex;justify-content:space-between;align-items:center;border:0;border-bottom:1px solid #edf2ef;background:white;padding:12px 6px;border-radius:8px;text-align:left;cursor:pointer}.balance-row:hover{background:var(--surface-muted)}.balance-row div{display:grid}.balance-row span{color:var(--muted);font-size:12px}.due{color:var(--danger)}.advance{color:#0f5f8c}.settled{color:var(--brand)}`,
    `.history-header{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}.history-filters{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.today-btn{border:1px solid var(--border-strong);border-radius:10px;background:var(--brand-soft);color:var(--brand);padding:8px 12px;font-weight:650;font-size:13px;cursor:pointer;min-height:42px}.history-filters input{height:42px;border:1px solid var(--border-strong);border-radius:10px;padding:0 12px;background:white}.filter-chip{display:flex;justify-content:space-between;align-items:center;gap:8px;background:var(--brand-soft);color:var(--brand);padding:8px 12px;border-radius:10px;margin:10px 0;font-size:13px;font-weight:600}.filter-chip button{border:0;background:none;color:var(--brand);font-weight:700;text-decoration:underline;cursor:pointer}.payment-row{display:grid;grid-template-columns:1fr auto;gap:8px;padding:12px 4px;border-bottom:1px solid #edf2ef}.payment-row>div{display:grid}.payment-row span,.payment-row small{color:var(--muted)}.payment-amount{text-align:right}.payment-amount button{border:0;background:none;color:var(--danger);cursor:pointer;font-weight:600}`,
    `.loading,.empty{padding:20px;text-align:center;color:var(--muted)}`,
    `.modal-backdrop{position:fixed;inset:0;background:rgba(15,36,28,.48);backdrop-filter:blur(3px);display:grid;place-items:center;padding:12px;z-index:60}.modal{width:min(680px,92vw);max-height:88vh;overflow-y:auto;background:white;border-radius:16px;padding:22px;box-shadow:var(--shadow-md)}.modal-header,.modal-actions{display:flex;justify-content:space-between;align-items:center}.modal-header h2{margin:0}.modal-header button{border:0;background:var(--surface-muted);border-radius:8px;width:36px;height:36px;font-size:20px;cursor:pointer}`,
    `.form-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:18px}.form-grid label{display:grid;gap:6px;font-weight:650;font-size:13px}.form-grid input,.form-grid select{height:44px;border:1px solid var(--border-strong);border-radius:10px;padding:0 10px;background:white}.form-grid .full{grid-column:1/-1}.modal-actions{margin-top:16px;gap:8px}.modal-actions button{border:1px solid var(--border-strong);background:white;border-radius:10px;padding:10px 14px;min-height:44px;cursor:pointer}.modal-actions .primary{border:0;background:var(--brand);color:white}.outstanding,.form-error{padding:10px 12px;border-radius:10px}.outstanding{background:var(--brand-soft);color:var(--brand)}.form-error{color:var(--danger);background:var(--danger-soft)}`,
    `@media(max-width:900px){.layout{grid-template-columns:1fr}.summary{grid-template-columns:1fr 1fr}}@media(max-width:600px){.page-header{flex-direction:column;align-items:stretch;gap:12px}.page-header h1{font-size:24px}.page-header .primary{width:100%;min-height:44px}.summary{gap:10px;margin:16px 0}.summary article{padding:14px}.summary strong{font-size:21px}.balances,.history{padding:14px}.balances{max-height:260px;overflow-y:auto}.balance-row{min-height:48px}.history-header{flex-direction:column;align-items:stretch;gap:10px}.history-filters{display:grid;grid-template-columns:auto 1fr;gap:8px}.history-filters input[type="search"]{grid-column:1 / -1;width:100%;height:44px}.history-filters input[type="date"]{width:100%;height:44px}.payment-amount button{min-height:36px;padding:4px 8px}.modal-backdrop{align-items:start;padding:16px 10px}.modal{width:100%;max-height:84vh;padding:16px 16px calc(20px + env(safe-area-inset-bottom))}.form-grid{grid-template-columns:1fr}.form-grid .full{grid-column:auto}.form-grid input,.form-grid select{height:44px}.modal-actions{gap:8px}.modal-actions button{flex:1;min-height:44px}}`
  ]
})
export class PaymentsPageComponent implements OnInit {
  private api = inject(PaymentService);
  private customersApi = inject(CustomerService);
  private fb = inject(FormBuilder);
  private cdr = inject(ChangeDetectorRef);
  private destroyRef = inject(DestroyRef);
  private searchTrigger$ = new Subject<string>();

  customers: Customer[] = [];
  payments: Payment[] = [];
  balances: Array<{ customer_id: string; customer_name: string; paid_paise: number; outstanding_paise: number; advance_paise?: number }> = [];
  totalPaid = 0;
  totalOutstanding = 0;
  selectedOutstanding = -1;
  searchText = '';
  selectedCustomerId = '';
  todayDate = this.today();
  dateFilter = this.todayDate;
  loading = false;
  showForm = false;
  saving = false;
  error = '';

  form = this.fb.nonNullable.group({
    customer_id: ['', Validators.required],
    amount: [0, [Validators.required, Validators.min(0.01)]],
    payment_date: [this.today(), Validators.required],
    payment_method: ['cash' as 'cash' | 'upi' | 'bank_transfer'],
    transaction_reference: ''
  });

  ngOnInit(): void {
    this.searchTrigger$.pipe(
      debounceTime(180),
      switchMap(term => this.api.list(this.selectedCustomerId, term, this.dateFilter)),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: result => {
        this.payments = result.data?.payments || [];
        this.totalPaid = result.data?.total_paid_paise || 0;
        this.totalOutstanding = result.data?.total_outstanding_paise || 0;
        this.balances = result.data?.customer_balances || [];
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.loading = false; this.cdr.markForCheck(); }
    });

    this.loadCustomers();
    this.loadPayments();
  }

  private today(): string {
    const now = new Date();
    const offset = now.getTimezoneOffset();
    return new Date(now.getTime() - offset * 60000).toISOString().slice(0, 10);
  }

  methodLabel(method: string): string {
    if (method === 'upi') return 'UPI';
    if (method === 'bank_transfer') return 'Bank transfer';
    return 'Cash';
  }

  loadCustomers(): void {
    const cached = this.customersApi.getCachedList();
    if (cached) {
      this.customers = cached.filter(c => c.status === 'active');
    }
    this.customersApi.list('', 'active').subscribe({
      next: result => { this.customers = result.data || []; this.cdr.markForCheck(); },
      error: () => { if (!cached) this.customers = []; }
    });
  }

  loadPayments(): void {
    const cached = (!this.selectedCustomerId && !this.searchText) ? this.api.getCached(this.dateFilter) : null;
    if (cached) {
      this.payments = cached.payments || [];
      this.totalPaid = cached.total_paid_paise || 0;
      this.totalOutstanding = cached.total_outstanding_paise || 0;
      this.balances = cached.customer_balances || [];
      this.loading = false;
    } else {
      this.loading = true;
    }
    this.api.list(this.selectedCustomerId, this.searchText, this.dateFilter).subscribe({
      next: result => {
        this.payments = result.data?.payments || [];
        this.totalPaid = result.data?.total_paid_paise || 0;
        this.totalOutstanding = result.data?.total_outstanding_paise || 0;
        this.balances = result.data?.customer_balances || [];
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.loading = false; this.cdr.markForCheck(); }
    });
  }

  setTodayFilter(): void {
    this.dateFilter = this.todayDate;
    this.loadPayments();
  }

  changeDateFilter(event: Event): void {
    this.dateFilter = (event.target as HTMLInputElement).value || this.todayDate;
    this.loadPayments();
  }

  search(event: Event): void {
    this.searchText = (event.target as HTMLInputElement).value;
    this.searchTrigger$.next(this.searchText);
  }

  selectCustomer(customerId: string): void {
    this.selectedCustomerId = this.selectedCustomerId === customerId ? '' : customerId;
    this.loadPayments();
  }

  openPayment(): void {
    this.error = '';
    this.selectedOutstanding = -1;
    this.form.reset({ customer_id:'', amount:0, payment_date:this.today(), payment_method:'cash', transaction_reference:'' });
    this.showForm = true;
  }

  closeForm(): void { this.showForm = false; this.saving = false; }

  updateOutstanding(): void {
    const customerId = this.form.getRawValue().customer_id;
    const balance = this.balances.find(item => item.customer_id === customerId);
    this.selectedOutstanding = balance?.outstanding_paise ?? -1;
  }

  savePayment(): void {
    if (this.form.invalid || this.saving) return;
    this.saving = true;
    this.error = '';
    this.api.create(this.form.getRawValue()).subscribe({
      next: () => { this.closeForm(); this.loadPayments(); },
      error: err => {
        this.error = err.error?.errors?.amount || err.error?.message || 'Unable to record payment';
        this.saving = false;
        this.cdr.markForCheck();
      }
    });
  }

  deletePayment(payment: Payment): void {
    if (!window.confirm(`Delete the ₹${payment.amount.toFixed(2)} payment for ${payment.customer_name}?`)) return;
    this.api.delete(payment.id).subscribe({ next: () => this.loadPayments() });
  }
}
