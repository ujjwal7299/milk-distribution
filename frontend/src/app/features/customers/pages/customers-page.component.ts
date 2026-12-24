import { ChangeDetectorRef, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { debounceTime, Subject, switchMap } from 'rxjs';
import { Customer, CustomerDetail, CustomerService } from '../services/customer.service';

@Component({
  selector: 'app-customers-page',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
  <div class="page-header">
    <div><h1>Customers</h1><p>Manage customer details, milk supply and payments.</p></div>
    <button class="primary" type="button" (click)="openCreate()">+ Add customer</button>
  </div>

  <div class="toolbar">
    <input type="search" placeholder="Search name or mobile number" [value]="searchText" (input)="search($event)">
    <select [value]="statusFilter" (change)="filterStatus($event)">
      <option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option>
    </select>
  </div>

  <div class="layout" [class.has-selected]="selected && detail">
    <section class="list-card">
      <div class="loading" *ngIf="loading">Loading customers…</div>
      <div class="empty" *ngIf="!loading && customers.length === 0">No customers found.</div>
      <div class="customer-row" *ngFor="let customer of customers" [class.selected]="selected?.id === customer.id" (click)="openDetail(customer)">
        <div class="avatar">{{customer.name.charAt(0).toUpperCase()}}</div>
        <div class="customer-info"><strong>{{customer.name}}</strong><span>{{customer.mobile}}</span></div>
        <span class="status" [class.inactive]="customer.status === 'inactive'">{{customer.status}}</span>
      </div>
    </section>

    <section class="detail-card" *ngIf="selected && detail">
      <button type="button" class="mobile-back" (click)="clearSelection()">← Back to customers</button>
      <div class="detail-header">
        <div><h2>{{detail.customer.name}}</h2><p>{{detail.customer.mobile}} · {{detail.customer.address || 'No address'}}</p></div>
        <div class="detail-actions">
          <button type="button" (click)="openEdit(detail.customer)">Edit</button>
          <button type="button" (click)="toggleStatus(detail.customer)">{{detail.customer.status === 'active' ? 'Deactivate' : 'Activate'}}</button>
          <button type="button" (click)="deleteCustomer(detail.customer)">Delete</button>
        </div>
      </div>

      <div class="profile-grid">
        <div><span>Milk type</span><strong>{{detail.customer.milk_type}}</strong></div>
        <div><span>Default quantity</span><strong>{{detail.customer.default_quantity}} L</strong></div>
        <div><span>Price</span><strong>₹{{detail.customer.individual_milk_price}}/L</strong></div>
        <div><span>Schedule</span><strong>{{detail.customer.delivery_schedule}}</strong></div>
        <div><span>Taking milk since</span><strong>{{(detail.customer.created_at | date:'dd MMM yyyy') || '—'}}</strong></div>
        <div><span>Opening balance</span><strong>₹{{(detail.customer.opening_balance || 0) | number:'1.2-2'}}</strong></div>
        <div><span>Total billed</span><strong>₹{{(detail.billing?.billed_amount || 0) | number:'1.2-2'}}</strong></div>
        <div><span>Total paid</span><strong class="paid-text">₹{{(detail.billing?.paid_amount || 0) | number:'1.2-2'}}</strong></div>
        <div><span>Due amount</span><strong class="due-text">₹{{(detail.billing?.due_amount || 0) | number:'1.2-2'}}</strong></div>
        <div *ngIf="(detail.billing?.advance_amount || 0) > 0"><span>Advance credit</span><strong class="advance-text">₹{{(detail.billing?.advance_amount || 0) | number:'1.2-2'}}</strong></div>
      </div>

      <div class="tabs">
        <button type="button" [class.active]="tab === 'deliveries'" (click)="tab = 'deliveries'">Milk supply</button>
        <button type="button" [class.active]="tab === 'payments'" (click)="tab = 'payments'">Payments</button>
        <button type="button" [class.active]="tab === 'bills'" (click)="tab = 'bills'">Bills</button>
      </div>

      <div class="history" *ngIf="tab === 'deliveries'">
        <div class="empty" *ngIf="detail.deliveries.length === 0">No milk supply records.</div>
        <div class="history-row" *ngFor="let row of detail.deliveries">
          <div><strong>{{row.delivery_date || 'Delivery'}}</strong><span>{{row.quantity || 0}} L · {{row.milk_type || ''}}</span></div>
          <strong>₹{{row.amount || 0}}</strong>
        </div>
      </div>

      <div class="history" *ngIf="tab === 'payments'">
        <div class="empty" *ngIf="detail.payments.length === 0">No payment records.</div>
        <div class="history-row" *ngFor="let row of detail.payments">
          <div><strong>₹{{row.amount || 0}}</strong><span>{{row.payment_date || ''}} · {{row.payment_method || ''}}</span></div>
          <strong>{{row.transaction_reference || ''}}</strong>
        </div>
      </div>

      <div class="history" *ngIf="tab === 'bills'">
        <div class="empty" *ngIf="detail.bills.length === 0">No bills generated.</div>
        <div class="history-row" *ngFor="let row of detail.bills">
          <div><strong>₹{{row.total_amount || row.bill_amount || 0}}</strong><span>{{row.billing_period || 'Monthly bill'}}</span></div>
          <strong>{{row.status || 'Finalized'}}</strong>
        </div>
      </div>

      <p class="notes" *ngIf="detail.customer.notes"><strong>Notes:</strong> {{detail.customer.notes}}</p>
    </section>

    <section class="detail-card empty-detail" *ngIf="!selected">
      <p>Select a customer to view complete details.</p>
    </section>
  </div>

  <div class="modal-backdrop" *ngIf="showForm">
    <form class="modal" [formGroup]="form" (ngSubmit)="saveCustomer()">
      <div class="modal-header"><h2>{{editingId ? 'Edit customer' : 'Add customer'}}</h2><button type="button" (click)="closeForm()">×</button></div>
      <div class="form-grid">
        <label>Customer name<input formControlName="name" placeholder="Customer name"></label>
        <label>Mobile number<input formControlName="mobile_number" placeholder="9876543210"></label>
        <label>Address<input formControlName="address" placeholder="Address"></label>
        <label>Milk type<input formControlName="milk_type" placeholder="Cow"></label>
        <label>Default quantity (L)<input type="number" step="0.25" formControlName="default_quantity"></label>
        <label>Price per litre (₹)<input type="number" step="0.01" formControlName="individual_milk_price"></label>
        <label>Opening balance (₹)<input type="number" min="0" step="0.01" formControlName="opening_balance" placeholder="0"></label>
        <label>Schedule<select formControlName="delivery_schedule"><option value="daily">Daily</option><option value="morning">Morning only</option><option value="evening">Evening only</option><option value="custom">Custom</option></select></label>
        <label>Status<select formControlName="status"><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
        <label class="full">Notes<textarea formControlName="notes" rows="3"></textarea></label>
      </div>
      <p class="form-error" *ngIf="error">{{error}}</p>
      <div class="modal-actions"><button type="button" (click)="closeForm()">Cancel</button><button class="primary" type="submit" [disabled]="form.invalid || saving">{{saving ? 'Saving…' : 'Save customer'}}</button></div>
    </form>
  </div>`,
  styles: [
    `.page-header{display:flex;justify-content:space-between;align-items:center}.page-header h1{margin:0;letter-spacing:-0.015em}.page-header p{color:var(--muted);margin:6px 0 0}`,
    `.primary{border:0;border-radius:10px;background:var(--brand);color:white;padding:11px 16px;font-weight:700;cursor:pointer}`,
    `.primary:hover:not(:disabled){background:var(--brand-hover)}`,
    `.toolbar{display:flex;gap:10px;margin:18px 0}.toolbar input,.toolbar select{height:44px;border:1px solid var(--border-strong);border-radius:10px;background:white;padding:0 12px}.toolbar input{flex:1}`,
    `.layout{display:grid;grid-template-columns:290px minmax(0,1fr);gap:16px}`,
    `.list-card,.detail-card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);min-height:420px;box-shadow:var(--shadow-sm);overflow:hidden}`,
    `.customer-row{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid #edf2ef;cursor:pointer}.customer-row:hover,.customer-row.selected{background:var(--brand-soft)}`,
    `.avatar{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:#daf0e4;color:var(--brand);font-weight:800}.customer-info{display:grid;gap:2px}.customer-info span{color:var(--muted);font-size:13px}.status{font-size:12px;font-weight:600;background:var(--brand-soft);color:var(--brand);border-radius:20px;padding:4px 10px}.status.inactive{background:#eef1ef;color:var(--muted)}`,
    `.detail-card{padding:20px}.mobile-back{display:none;margin-bottom:12px;border:1px solid var(--border);background:var(--surface-muted);color:var(--brand);border-radius:10px;padding:8px 12px;font-weight:700;cursor:pointer;min-height:40px}.detail-header{display:flex;justify-content:space-between;gap:12px}.detail-header h2{margin:0}.detail-header p{color:var(--muted)}.detail-actions{display:flex;gap:8px;flex-wrap:wrap}.detail-actions button{border:1px solid var(--border-strong);background:white;border-radius:10px;padding:8px 12px;color:var(--text);font-weight:600;cursor:pointer;min-height:40px}`,
    `.profile-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:18px 0}.profile-grid div{background:var(--surface-muted);border:1px solid #e9f0ec;border-radius:10px;padding:12px;display:grid}.profile-grid span{color:var(--muted);font-size:12px}.profile-grid strong{margin-top:5px}.paid-text{color:var(--brand)}.due-text{color:var(--danger)}.advance-text{color:#0f5f8c}`,
    `.tabs{display:flex;border-bottom:1px solid var(--border)}.tabs button{border:0;background:none;padding:10px 14px;cursor:pointer;color:var(--muted);font-weight:600}.tabs button.active{color:var(--brand);border-bottom:2px solid var(--brand);font-weight:700}`,
    `.history-row{display:flex;justify-content:space-between;align-items:center;padding:12px 4px;border-bottom:1px solid #edf2ef}.history-row div{display:grid}.history-row span{color:var(--muted);font-size:12px}`,
    `.empty,.loading,.empty-detail{display:grid;place-items:center;color:var(--muted)}.notes{background:#fff8e7;border-radius:10px;padding:12px}`,
    `.modal-backdrop{position:fixed;inset:0;background:rgba(15,36,28,.48);backdrop-filter:blur(3px);display:grid;place-items:center;padding:12px;z-index:60}.modal{width:min(680px,92vw);max-height:88vh;overflow-y:auto;background:white;border-radius:16px;padding:22px;box-shadow:var(--shadow-md)}.modal-header,.modal-actions{display:flex;justify-content:space-between;align-items:center}.modal-header h2{margin:0}.modal-header button{border:0;background:var(--surface-muted);border-radius:8px;width:36px;height:36px;font-size:20px;cursor:pointer}`,
    `.form-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:18px}.form-grid label{display:grid;gap:6px;font-weight:650;font-size:13px}.form-grid input,.form-grid select,.form-grid textarea{border:1px solid #d7e0db;border-radius:8px;padding:10px;min-height:44px;background:white}.form-grid .full{grid-column:1/-1}.modal-actions{margin-top:16px;gap:8px}.modal-actions button{border:1px solid #d7e0db;background:white;border-radius:8px;padding:10px 14px;min-height:44px;cursor:pointer}.modal-actions .primary{border:0;background:#1d7554;color:white}.form-error{color:#a83a3a}`,
    `@media(max-width:900px){.layout{grid-template-columns:1fr}.layout.has-selected .list-card{display:none}.mobile-back{display:inline-flex;align-items:center}.detail-card.empty-detail{display:none}.profile-grid{grid-template-columns:1fr 1fr}}@media(max-width:600px){.page-header{flex-direction:column;align-items:stretch;gap:12px}.page-header h1{font-size:24px}.toolbar{flex-direction:column;margin:16px 0}.toolbar input,.toolbar select{height:44px}.detail-card{padding:14px;min-height:auto}.detail-header{flex-direction:column}.detail-actions button{flex:1}.tabs button{flex:1;padding:12px 6px;font-size:14px}.profile-grid,.form-grid{grid-template-columns:1fr 1fr}.form-grid{grid-template-columns:1fr}.form-grid .full{grid-column:auto}.modal-backdrop{align-items:start;padding:16px 10px}.modal{width:100%;max-height:84vh;padding:16px 16px calc(20px + env(safe-area-inset-bottom))}.modal-actions button{flex:1}}`
  ]
})
export class CustomersPageComponent {
  private api = inject(CustomerService);
  private fb = inject(FormBuilder);
  private cdr = inject(ChangeDetectorRef);
  private destroyRef = inject(DestroyRef);
  private filterTrigger$ = new Subject<{ search: string; status: string }>();
  private detailTrigger$ = new Subject<string>();

  customers: Customer[] = [];
  selected: Customer | null = null;
  detail: CustomerDetail | null = null;
  tab: 'deliveries' | 'payments' | 'bills' = 'deliveries';
  searchText = '';
  statusFilter = '';
  loading = false;
  showForm = false;
  saving = false;
  editingId: string | null = null;
  error = '';

  form = this.fb.nonNullable.group({
    name: ['', Validators.required],
    mobile_number: ['', Validators.required],
    address: '', milk_type: 'Cow',
    default_quantity: [1, [Validators.required, Validators.min(0.1)]],
    individual_milk_price: [0, [Validators.required, Validators.min(0.01)]],
    opening_balance: [0, [Validators.required, Validators.min(0)]],
    delivery_schedule: ['daily' as 'daily' | 'morning' | 'evening' | 'custom'],
    status: ['active' as 'active' | 'inactive'], notes: ''
  });

  constructor() {
    this.filterTrigger$.pipe(
      debounceTime(180),
      switchMap(({ search, status }) => this.api.list(search, status)),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: result => {
        this.customers = result.data || [];
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.customers = [];
        this.loading = false;
        this.cdr.markForCheck();
      }
    });

    this.detailTrigger$.pipe(
      switchMap(id => this.api.detail(id)),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: result => {
        this.detail = result.data;
        this.selected = result.data.customer;
        this.cdr.markForCheck();
      },
      error: () => {
        this.detail = null;
        this.selected = null;
        this.cdr.markForCheck();
      }
    });

    this.load();
  }

  load(): void {
    const cached = (!this.searchText && !this.statusFilter) ? this.api.getCachedList() : null;
    if (cached) {
      this.customers = cached;
      this.loading = false;
    } else {
      this.loading = true;
    }
    this.api.list(this.searchText, this.statusFilter).subscribe({
      next: result => {
        this.customers = result.data || [];
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        if (!cached) this.customers = [];
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  search(event: Event): void {
    this.searchText = (event.target as HTMLInputElement).value;
    this.filterTrigger$.next({ search: this.searchText, status: this.statusFilter });
  }

  filterStatus(event: Event): void {
    this.statusFilter = (event.target as HTMLSelectElement).value;
    this.load();
  }

  openCreate(): void {
    this.editingId = null; this.error = '';
    this.form.reset({ name:'', mobile_number:'', address:'', milk_type:'Cow', default_quantity:1, individual_milk_price:0, opening_balance:0, delivery_schedule:'daily', status:'active', notes:'' });
    this.showForm = true;
  }

  openEdit(customer: Customer): void {
    this.editingId = customer.id; this.error = '';
    this.form.reset({ name:customer.name, mobile_number:customer.mobile, address:customer.address || '', milk_type:customer.milk_type, default_quantity:customer.default_quantity, individual_milk_price:customer.individual_milk_price, opening_balance:customer.opening_balance || 0, delivery_schedule:customer.delivery_schedule, status:customer.status, notes:customer.notes || '' });
    this.showForm = true;
  }

  closeForm(): void { this.showForm = false; this.saving = false; }

  saveCustomer(): void {
    if (this.form.invalid || this.saving) return;
    this.saving = true;
    this.error = '';
    const payload = this.form.getRawValue();
    const request$ = this.editingId
      ? this.api.update(this.editingId, payload)
      : this.api.create(payload);

    request$.subscribe({
      next: () => {
        const updatedId = this.editingId;
        this.showForm = false;
        this.saving = false;
        this.editingId = null;
        this.load();
        if (updatedId && this.selected?.id === updatedId) {
          this.openDetailById(updatedId);
        }
        this.cdr.markForCheck();
      },
      error: err => {
        this.error = err.error?.errors?.mobile_number || err.error?.message || 'Unable to save customer';
        this.saving = false;
        this.cdr.markForCheck();
      }
    });
  }

  openDetail(customer: Customer): void {
    this.selected = customer;
    this.tab = 'deliveries';
    const cached = this.api.getCachedDetail(customer.id);
    this.detail = cached || { customer, deliveries: [], payments: [], bills: [] };
    this.detailTrigger$.next(customer.id);
  }

  clearSelection(): void {
    this.selected = null;
    this.detail = null;
  }

  openDetailById(id: string): void {
    const cached = this.api.getCachedDetail(id);
    if (cached) {
      this.detail = cached;
      this.selected = cached.customer;
    }
    this.detailTrigger$.next(id);
  }

  toggleStatus(customer: Customer): void {
    const status = customer.status === 'active' ? 'inactive' : 'active';
    this.api.updateStatus(customer.id, status).subscribe({ next: () => { this.load(); this.openDetailById(customer.id); } });
  }

  deleteCustomer(customer: Customer): void {
    if (!window.confirm(`Delete ${customer.name}?`)) return;
    this.api.delete(customer.id).subscribe({ next: () => { this.selected = null; this.detail = null; this.load(); } });
  }
}
