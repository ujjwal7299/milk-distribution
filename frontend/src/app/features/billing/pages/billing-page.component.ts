import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { BillingCustomer, BillingService } from '../services/billing.service';

@Component({
  selector: 'app-billing-page',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  template: `
    <div class="page-header">
      <div>
        <h1>Billing</h1>
        <p>Review each customer's billed, paid, and due amounts and settle bills.</p>
      </div>
    </div>

    <div class="summary">
      <article><span>Total billed</span><strong>₹{{totalBilled / 100 | number:'1.2-2'}}</strong></article>
      <article><span>Total received</span><strong>₹{{totalPaid / 100 | number:'1.2-2'}}</strong></article>
      <article><span>Total due</span><strong class="due-text">₹{{totalDue / 100 | number:'1.2-2'}}</strong></article>
      <article *ngIf="totalAdvance > 0"><span>Total advance</span><strong class="advance-text">₹{{totalAdvance / 100 | number:'1.2-2'}}</strong></article>
    </div>

    <section class="billing-card">
      <form class="search-bar" (submit)="onSearch($event)">
        <input
          type="search"
          name="search"
          [(ngModel)]="searchText"
          (input)="onSearchInput()"
          placeholder="Search customer by name or mobile number"
        >
        <button class="primary" type="submit">Search</button>
        <button type="button" *ngIf="searchText" (click)="clearSearch()">Clear</button>
      </form>

      <p class="feedback" *ngIf="feedback">{{feedback}}</p>
      <p class="load-error" *ngIf="loadError">{{loadError}}</p>

      <div class="loading" *ngIf="loading">Loading customer bills…</div>
      <div class="empty" *ngIf="!loading && customers.length === 0">No customers found.</div>

      <div class="billing-table" *ngIf="!loading && customers.length > 0">
        <div class="table-row table-head">
          <strong>Customer</strong>
          <strong>Milk</strong>
          <strong>Total billed</strong>
          <strong>Paid</strong>
          <strong>Due / Advance</strong>
          <strong>Action</strong>
        </div>

        <div class="table-row" *ngFor="let customer of visibleCustomers; trackBy: trackByCustomerId">
          <span class="customer-cell">
            <strong>{{customer.name}}</strong>
            <small>{{customer.mobile}} · {{customer.status}}</small>
            <small *ngIf="customer.last_payment_date">Last paid: {{customer.last_payment_date}}</small>
          </span>
          <span>{{customer.milk_type}}</span>
          <span>₹{{customer.billed_amount | number:'1.2-2'}}</span>
          <span class="paid-text">₹{{customer.paid_amount | number:'1.2-2'}}</span>
          <span
            [class.due-text]="customer.due_paise > 0"
            [class.advance-text]="customer.due_paise === 0 && (customer.advance_paise || 0) > 0"
            [class.settled-text]="customer.due_paise === 0 && !(customer.advance_paise || 0)"
          >
            <strong *ngIf="customer.due_paise > 0">₹{{customer.due_amount | number:'1.2-2'}}</strong>
            <strong *ngIf="customer.due_paise === 0 && (customer.advance_paise || 0) > 0">
              Adv ₹{{(customer.advance_amount || 0) | number:'1.2-2'}}
            </strong>
            <strong *ngIf="customer.due_paise === 0 && !(customer.advance_paise || 0)">₹0.00</strong>
          </span>
          <span class="row-actions">
            <button
              type="button"
              [class.primary]="customer.due_paise > 0"
              (click)="openSettle(customer)"
            >
              {{customer.due_paise > 0 ? 'Settle bill' : 'Add advance'}}
            </button>
          </span>
        </div>
      </div>
      <div class="show-more" *ngIf="!loading && customers.length > visibleLimit">
        <button type="button" (click)="showMore()">
          Show more ({{customers.length - visibleLimit}} remaining)
        </button>
      </div>
    </section>

    <div class="modal-backdrop" *ngIf="settlingCustomer as target">
      <form class="modal" [formGroup]="form" (ngSubmit)="submitSettle()">
        <div class="modal-header">
          <h2>Settle bill — {{target.name}}</h2>
          <button type="button" (click)="closeSettle()">×</button>
        </div>

        <div class="balance-summary">
          <div><span>Total billed</span><strong>₹{{target.billed_amount | number:'1.2-2'}}</strong></div>
          <div><span>Already paid</span><strong>₹{{target.paid_amount | number:'1.2-2'}}</strong></div>
          <div *ngIf="target.due_paise > 0"><span>Current due</span><strong class="due-text">₹{{target.due_amount | number:'1.2-2'}}</strong></div>
          <div *ngIf="target.due_paise === 0"><span>Current advance</span><strong class="advance-text">₹{{(target.advance_amount || 0) | number:'1.2-2'}}</strong></div>
        </div>

        <div class="form-grid">
          <label class="full">
            <span>Amount received (₹)</span>
            <div class="amount-row">
              <input type="number" min="0.01" step="0.01" formControlName="amount">
              <button type="button" *ngIf="target.due_paise > 0" (click)="fillFullDue(target)">Full due</button>
            </div>
          </label>
          <label>
            Payment date
            <input type="date" formControlName="payment_date">
          </label>
          <label>
            Payment method
            <select formControlName="payment_method">
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="bank_transfer">Bank transfer</option>
            </select>
          </label>
          <label class="full">
            Note / reference <small>(optional)</small>
            <input formControlName="transaction_reference" placeholder="Bill settlement">
          </label>
        </div>

        <p class="preview" *ngIf="enteredAmount > 0 && previewAdvance === 0">
          Remaining due after payment: <strong>₹{{remainingDue | number:'1.2-2'}}</strong>
        </p>
        <p class="preview advance-preview" *ngIf="enteredAmount > 0 && previewAdvance > 0">
          Advance credit after payment: <strong>₹{{previewAdvance | number:'1.2-2'}}</strong>
        </p>
        <p class="form-error" *ngIf="error">{{error}}</p>

        <div class="modal-actions">
          <button type="button" (click)="closeSettle()">Cancel</button>
          <button
            class="primary"
            type="submit"
            [disabled]="form.invalid || saving"
          >
            {{saving ? 'Saving…' : 'Confirm payment'}}
          </button>
        </div>
      </form>
    </div>
  `,
  styles: [
    `.page-header h1{margin:0;letter-spacing:-0.015em}.page-header p{color:var(--muted);margin:6px 0 0}`,
    `.summary{display:grid;grid-template-columns:repeat(3,minmax(160px,1fr));gap:14px;margin:18px 0}`,
    `.summary article{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:18px;display:grid;gap:8px;box-shadow:var(--shadow-sm)}`,
    `.summary span{color:var(--muted);font-size:13px;font-weight:550}.summary strong{font-size:26px}`,
    `.due-text{color:var(--danger)}.paid-text,.settled-text{color:var(--brand)}.advance-text{color:#0f5f8c}`,
    `.billing-card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:18px;box-shadow:var(--shadow-sm)}`,
    `.search-bar{display:flex;gap:8px;margin-bottom:14px}.search-bar input{flex:1;height:44px;border:1px solid var(--border-strong);border-radius:10px;padding:0 12px;background:white}`,
    `.search-bar button,.row-actions button,.amount-row button,.modal-actions button{border:1px solid var(--border-strong);background:white;border-radius:10px;padding:10px 14px;color:var(--brand);font-weight:700;cursor:pointer;min-height:42px}`,
    `.primary{border:0 !important;background:var(--brand) !important;color:white !important}`,
    `.primary:hover:not(:disabled){background:var(--brand-hover) !important}`,
    `button:disabled{opacity:.55;cursor:not-allowed}`,
    `.feedback{color:var(--brand);background:var(--brand-soft);padding:10px 12px;border-radius:10px;margin:0 0 12px}`,
    `.load-error,.form-error{color:var(--danger);background:var(--danger-soft);padding:10px 12px;border-radius:10px;margin:0 0 12px}`,
    `.billing-table{border:1px solid var(--border);border-radius:12px;overflow:auto}`,
    `.table-row{width:100%;display:grid;grid-template-columns:1.5fr 0.8fr 1fr 1fr 1fr 0.9fr;align-items:center;gap:12px;padding:12px 14px;border-bottom:1px solid #edf2ef}`,
    `.table-row:hover:not(.table-head){background:#f9fcfa}`,
    `.table-row:last-child{border-bottom:0}.table-head{background:var(--surface-muted);color:var(--muted);font-size:13px}`,
    `.customer-cell{display:grid;gap:3px}.customer-cell small{color:var(--muted);font-size:12px}`,
    `.row-actions{display:flex;justify-content:flex-start}`,
    `.loading,.empty{padding:24px;text-align:center;color:var(--muted)}`,
    `.show-more{margin-top:12px;display:flex;justify-content:center}.show-more button{border:1px solid var(--border-strong);background:var(--surface-muted);color:var(--brand);border-radius:10px;padding:10px 16px;font-weight:650;cursor:pointer;min-height:42px}`,
    `.modal-backdrop{position:fixed;inset:0;background:rgba(15,36,28,.48);backdrop-filter:blur(3px);display:grid;place-items:center;padding:12px;z-index:60}`,
    `.modal{width:min(640px,92vw);max-height:88vh;overflow-y:auto;background:white;border-radius:16px;padding:22px;box-shadow:var(--shadow-md)}`,
    `.modal-header,.modal-actions{display:flex;justify-content:space-between;align-items:center}`,
    `.modal-header h2{margin:0}.modal-header button{border:0;background:var(--surface-muted);border-radius:8px;width:36px;height:36px;font-size:20px;cursor:pointer}`,
    `.balance-summary{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:16px 0}`,
    `.balance-summary div{background:#f7faf8;border-radius:8px;padding:10px 12px;display:grid;gap:4px}`,
    `.balance-summary span{color:#748078;font-size:12px}`,
    `.form-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.form-grid label{display:grid;gap:6px;font-weight:650;font-size:13px}`,
    `.form-grid input,.form-grid select{height:42px;border:1px solid #d7e0db;border-radius:8px;padding:0 10px}`,
    `.form-grid .full{grid-column:1/-1}.amount-row{display:flex;gap:8px}.amount-row input{flex:1}`,
    `.preview{background:#edf7f2;color:#1d7554;padding:10px 12px;border-radius:8px;margin:14px 0 0}.advance-preview{background:#eaf4fb;color:#0f5f8c}`,
    `.modal-actions{margin-top:16px}`,
    `@media(max-width:950px){.table-row{grid-template-columns:1.3fr 0.7fr 0.9fr 0.9fr 0.9fr 0.9fr}}`,
    `@media(max-width:768px){.page-header h1{font-size:24px}.summary{grid-template-columns:repeat(2,1fr);gap:10px;margin:16px 0}.summary article{padding:14px;gap:4px}.summary span{font-size:13px}.summary strong{font-size:21px}.summary article:last-child{grid-column:1 / -1}.billing-card{padding:14px}.search-bar{flex-wrap:wrap}.search-bar input{min-width:100%;height:44px}.search-bar button{flex:1;min-height:44px}.billing-table{border:0;overflow:visible}.table-head{display:none}.table-row{grid-template-columns:repeat(3,1fr);gap:8px;padding:14px;border:1px solid #e2e9e5;border-radius:10px;margin-bottom:10px;background:#fff}.table-row:last-child{border-bottom:1px solid #e2e9e5;margin-bottom:0}.table-row>.customer-cell{grid-column:1 / 3;grid-row:1}.table-row>span:nth-child(2){grid-column:3;grid-row:1;text-align:right;color:#66736d;font-size:13px;align-self:start}.table-row>span:nth-child(3),.table-row>span:nth-child(4),.table-row>span:nth-child(5){font-size:14px;padding-top:6px;border-top:1px solid #f0f4f1}.table-row>span:nth-child(3)::before{content:"Billed";display:block;font-size:11px;color:#748078;font-weight:500}.table-row>span:nth-child(4)::before{content:"Paid";display:block;font-size:11px;color:#748078;font-weight:500}.table-row>span:nth-child(5)::before{content:"Due";display:block;font-size:11px;color:#748078;font-weight:500}.table-row>.row-actions{grid-column:1 / -1;margin-top:4px}.row-actions button{width:100%;min-height:44px}.modal-backdrop{align-items:start;padding:16px 10px}.modal{width:100%;max-height:84vh;padding:16px 16px calc(20px + env(safe-area-inset-bottom))}.balance-summary{grid-template-columns:repeat(3,1fr);gap:6px}.balance-summary div{padding:8px}.balance-summary strong{font-size:13px}.form-grid{grid-template-columns:1fr}.form-grid .full{grid-column:auto}.form-grid input,.form-grid select{height:44px}.amount-row button{min-height:44px}.modal-actions{gap:8px}.modal-actions button{flex:1;min-height:44px}}`
  ]
})
export class BillingPageComponent implements OnInit {
  private api = inject(BillingService);
  private fb = inject(FormBuilder);
  private cdr = inject(ChangeDetectorRef);

  allCustomers: BillingCustomer[] = [];
  customers: BillingCustomer[] = [];
  visibleLimit = 50;
  totalBilled = 0;
  totalPaid = 0;
  totalDue = 0;
  totalAdvance = 0;
  searchText = '';
  loading = true;
  loadError = '';
  feedback = '';

  settlingCustomer: BillingCustomer | null = null;
  saving = false;
  error = '';

  form = this.fb.nonNullable.group({
    amount: [0, [Validators.required, Validators.min(0.01)]],
    payment_date: [this.today(), Validators.required],
    payment_method: ['cash' as 'cash' | 'upi' | 'bank_transfer'],
    transaction_reference: ''
  });

  ngOnInit(): void {
    this.load();
  }

  private today(): string {
    const now = new Date();
    const offset = now.getTimezoneOffset();
    return new Date(now.getTime() - offset * 60000).toISOString().slice(0, 10);
  }

  get enteredAmount(): number {
    return Number(this.form.getRawValue().amount || 0);
  }

  get remainingDue(): number {
    if (!this.settlingCustomer) return 0;
    const net = this.settlingCustomer.billed_paise - (this.settlingCustomer.paid_paise + Math.round(this.enteredAmount * 100));
    return Math.max(net, 0) / 100;
  }

  get previewAdvance(): number {
    if (!this.settlingCustomer) return 0;
    const net = (this.settlingCustomer.paid_paise + Math.round(this.enteredAmount * 100)) - this.settlingCustomer.billed_paise;
    return Math.max(net, 0) / 100;
  }

  get visibleCustomers(): BillingCustomer[] {
    return this.customers.slice(0, this.visibleLimit);
  }

  trackByCustomerId(_: number, customer: BillingCustomer): string {
    return customer.customer_id;
  }

  showMore(): void {
    this.visibleLimit += 50;
  }

  private applyFilter(): void {
    const term = this.searchText.trim().toLowerCase();
    this.visibleLimit = 50;
    this.customers = term
      ? this.allCustomers.filter(c =>
          c.name.toLowerCase().includes(term) || c.mobile.toLowerCase().includes(term)
        )
      : this.allCustomers;
  }

  onSearch(event: Event): void {
    event.preventDefault();
    this.applyFilter();
  }

  onSearchInput(): void {
    this.applyFilter();
  }

  clearSearch(): void {
    this.searchText = '';
    this.applyFilter();
  }

  load(): void {
    const cached = this.api.getCached();
    if (cached) {
      this.allCustomers = cached.customers || [];
      this.totalBilled = cached.total_billed_paise || 0;
      this.totalPaid = cached.total_paid_paise || 0;
      this.totalDue = cached.total_due_paise || 0;
      this.totalAdvance = cached.total_advance_paise || 0;
      this.applyFilter();
      this.loading = false;
    } else {
      this.loading = true;
    }
    this.loadError = '';
    this.api.list().subscribe({
      next: result => {
        this.allCustomers = result.data?.customers || [];
        this.totalBilled = result.data?.total_billed_paise || 0;
        this.totalPaid = result.data?.total_paid_paise || 0;
        this.totalDue = result.data?.total_due_paise || 0;
        this.totalAdvance = result.data?.total_advance_paise || 0;
        this.applyFilter();
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: err => {
        if (!cached) {
          this.allCustomers = [];
          this.customers = [];
          this.loadError = err.error?.message || 'Unable to load billing records.';
        }
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  openSettle(customer: BillingCustomer): void {
    this.settlingCustomer = customer;
    this.error = '';
    this.feedback = '';
    this.form.reset({
      amount: customer.due_paise > 0 ? customer.due_amount : 0,
      payment_date: this.today(),
      payment_method: 'cash',
      transaction_reference: customer.due_paise > 0 ? 'Bill settlement' : 'Advance payment'
    });
  }

  fillFullDue(customer: BillingCustomer): void {
    this.form.patchValue({ amount: customer.due_amount });
  }

  closeSettle(): void {
    this.settlingCustomer = null;
    this.saving = false;
    this.error = '';
  }

  submitSettle(): void {
    if (!this.settlingCustomer || this.form.invalid || this.saving) return;
    this.saving = true;
    this.error = '';
    const value = this.form.getRawValue();
    this.api.settle({
      customer_id: this.settlingCustomer.customer_id,
      amount: Number(value.amount),
      payment_date: value.payment_date,
      payment_method: value.payment_method,
      transaction_reference: value.transaction_reference.trim() || 'Bill settlement'
    }).subscribe({
      next: result => {
        const updated = result.data?.customer;
        const paidAmount = Number(value.amount);
        const paid = paidAmount.toFixed(2);
        const customerName = updated?.name || this.settlingCustomer?.name || 'Customer';
        if (updated) {
          this.allCustomers = this.allCustomers.map(c => c.customer_id === updated.customer_id ? updated : c);
          this.totalPaid = this.allCustomers.reduce((sum, c) => sum + c.paid_paise, 0);
          this.totalDue = this.allCustomers.reduce((sum, c) => sum + c.due_paise, 0);
          this.totalAdvance = this.allCustomers.reduce((sum, c) => sum + (c.advance_paise || 0), 0);
          this.applyFilter();
          this.api.setCached({
            total_billed_paise: this.totalBilled,
            total_paid_paise: this.totalPaid,
            total_due_paise: this.totalDue,
            total_advance_paise: this.totalAdvance,
            customers: this.allCustomers
          });
        }
        this.closeSettle();
        const statusMsg = (updated?.advance_paise || 0) > 0
          ? `Advance credit: ₹${(updated?.advance_amount || 0).toFixed(2)}.`
          : `Remaining due: ₹${(updated ? updated.due_amount : 0).toFixed(2)}.`;
        this.feedback = `Recorded ₹${paid} for ${customerName}. ${statusMsg}`;
        this.cdr.markForCheck();
      },
      error: err => {
        this.error = err.error?.errors?.amount || err.error?.message || 'Unable to settle bill.';
        this.saving = false;
        this.cdr.markForCheck();
      }
    });
  }
}
