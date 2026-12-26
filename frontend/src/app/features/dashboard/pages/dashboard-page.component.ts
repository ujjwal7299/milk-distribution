import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../auth/services/auth.service';
import { DashboardCustomer, DashboardData, DeliveryService } from '../../deliveries/services/delivery.service';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="dashboard">
      <h1>Good day, {{supplierName}}</h1>
      <p>Live milk distribution for {{data?.business_date || 'today'}}.</p>

      <div class="cards">
        <article><span>Active customers</span><strong>{{data?.active_customers || 0}}</strong></article>
        <article><span>Today’s delivery</span><strong>{{(data?.today_delivery_liters || 0) | number:'1.0-3'}} L</strong></article>
        <article><span>Today’s sales</span><strong>₹{{(data?.today_sales || 0) | number:'1.2-2'}}</strong></article>
        <article><span>Outstanding</span><strong>₹{{(data?.outstanding || 0) | number:'1.2-2'}}</strong></article>
      </div>

      <section class="customer-section">
        <div class="section-header">
          <div>
            <h2>Customers</h2>
            <p>Search a customer, mark milk as distributed, or adjust today’s quantity.</p>
          </div>
        </div>

        <form class="search-bar" (submit)="onSearch($event)">
          <input type="search" name="search" [(ngModel)]="searchText" placeholder="Search customer by name or mobile">
          <button class="primary" type="submit">Search</button>
          <button type="button" *ngIf="appliedSearch" (click)="clearSearch()">Clear</button>
        </form>
        <div class="filter-pills" role="tablist" aria-label="Filter by delivery status">
          <button type="button" class="filter-pill" [class.active]="deliveryFilter === 'all'" (click)="deliveryFilter = 'all'">
            All ({{customers.length}})
          </button>
          <button type="button" class="filter-pill" [class.active]="deliveryFilter === 'distributed'" (click)="deliveryFilter = 'distributed'">
            Distributed ({{distributedCount}})
          </button>
          <button type="button" class="filter-pill" [class.active]="deliveryFilter === 'pending'" (click)="deliveryFilter = 'pending'">
            Non-distributed ({{pendingCount}})
          </button>
        </div>
        <p class="feedback" *ngIf="message">{{message}}</p>

        <div class="loading" *ngIf="loading">Loading customers…</div>
        <div class="empty" *ngIf="!loading && filteredCustomers.length === 0">No customers found.</div>
        <div class="customer-table" *ngIf="!loading && filteredCustomers.length > 0">
          <div class="table-row table-head">
            <strong>Name</strong>
            <strong>Mobile</strong>
            <strong>Milk</strong>
            <strong>Daily milk</strong>
            <strong>Actions</strong>
            <strong>Remaining amount</strong>
          </div>
          <div class="table-row" *ngFor="let customer of filteredCustomers">
            <span>
              <strong>{{customer.name}}</strong>
              <small *ngIf="customer.distributed_today">Distributed today {{customer.today_quantity | number:'1.0-3'}} L</small>
            </span>
            <span>{{customer.mobile}}</span>
            <span>{{customer.milk_type}}</span>
            <span>{{customer.default_quantity | number:'1.0-3'}} L</span>
            <span class="row-actions">
              <ng-container *ngIf="adjustingId !== customer.id; else adjustForm">
                <button
                  type="button"
                  [class.primary]="!customer.distributed_today"
                  [class.distributed-btn]="customer.distributed_today"
                  [disabled]="busyId === customer.id || customer.status !== 'active'"
                  (click)="distribute(customer)"
                >
                  {{customer.distributed_today ? 'Distributed ✓' : 'Distribute'}}
                </button>
                <button type="button" title="Adjust today's quantity" [disabled]="busyId === customer.id || customer.status !== 'active'" (click)="startAdjust(customer)">Adjust</button>
              </ng-container>
              <ng-template #adjustForm>
                <input type="number" min="0.1" step="0.25" [(ngModel)]="adjustQuantity" [ngModelOptions]="{standalone: true}">
                <button type="button" class="primary" [disabled]="busyId === customer.id" (click)="saveAdjust(customer)">Save</button>
                <button type="button" (click)="cancelAdjust()">Cancel</button>
              </ng-template>
            </span>
            <span class="amount" [class.due-text]="customer.outstanding_amount > 0" [class.advance-text]="customer.outstanding_amount === 0 && (customer.advance_amount || 0) > 0">
              <ng-container *ngIf="customer.outstanding_amount > 0">₹{{customer.outstanding_amount | number:'1.2-2'}}</ng-container>
              <ng-container *ngIf="customer.outstanding_amount === 0 && (customer.advance_amount || 0) > 0">Adv ₹{{(customer.advance_amount || 0) | number:'1.2-2'}}</ng-container>
              <ng-container *ngIf="customer.outstanding_amount === 0 && !(customer.advance_amount || 0)">₹0.00</ng-container>
            </span>
          </div>
        </div>
      </section>
    </div>`,
  styles: [
    `.dashboard h1{margin:0 0 4px;letter-spacing:-0.015em}.dashboard p{color:var(--muted);margin:0}`,
    `.cards{display:grid;grid-template-columns:repeat(4,minmax(160px,1fr));gap:14px;margin-top:20px}`,
    `.cards article{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:18px;display:grid;gap:8px;box-shadow:var(--shadow-sm)}`,
    `.cards span{color:var(--muted);font-size:13px;font-weight:550}.cards strong{font-size:26px;letter-spacing:-0.01em}`,
    `.section-header button,.search-bar button,.row-actions button{border:1px solid var(--border-strong);background:white;border-radius:10px;padding:10px 14px;color:var(--brand);font-weight:650;cursor:pointer;min-height:42px}`,
    `.filter-pills{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}`,
    `.filter-pill{border:1px solid var(--border-strong);background:var(--surface-muted);color:var(--muted);border-radius:999px;padding:7px 14px;font-size:13px;font-weight:700;cursor:pointer;min-height:36px}`,
    `.filter-pill.active{background:var(--brand-soft);border-color:var(--brand);color:var(--brand)}`,
    `.primary{border:0 !important;background:var(--brand) !important;color:white !important}`,
    `.primary:hover:not(:disabled){background:var(--brand-hover) !important}`,
    `.distributed-btn{background:var(--brand-soft) !important;color:var(--brand) !important;border-color:var(--border-strong) !important}`,
    `.customer-section{margin-top:20px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:18px;box-shadow:var(--shadow-sm)}`,
    `.section-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}.section-header h2{margin:0}.section-header p{margin:4px 0 0}`,
    `.search-bar{display:flex;gap:8px;margin-bottom:14px}.search-bar input{flex:1;height:44px;border:1px solid var(--border-strong);border-radius:10px;padding:0 12px;background:white}`,
    `.feedback{color:var(--brand);background:var(--brand-soft);padding:10px 12px;border-radius:10px;margin:0 0 12px;font-weight:550}`,
    `.customer-table{border:1px solid var(--border);border-radius:12px;overflow:auto}`,
    `.table-row{width:100%;display:grid;grid-template-columns:1.2fr 0.9fr 0.6fr 0.75fr minmax(172px,1.25fr) 0.95fr;align-items:center;gap:12px;padding:11px 14px;border-bottom:1px solid #edf2ef}`,
    `.table-row:hover:not(.table-head){background:#f9fcfa}`,
    `.table-row:last-child{border-bottom:0}.table-head{background:var(--surface-muted);color:var(--muted);font-size:13px}.table-row span{display:grid;gap:4px}.table-row small{color:var(--brand);font-size:12px}`,
    `.table-row span.row-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.row-actions button{padding:6px 11px;font-size:13px;white-space:nowrap;flex:0 0 auto;min-height:36px}.row-actions input{width:72px;height:36px;border:1px solid var(--border-strong);border-radius:8px;padding:0 8px}`,
    `.amount{font-weight:800;text-align:right}.due-text{color:var(--danger) !important}.advance-text{color:#0f5f8c !important}.loading,.empty{padding:24px;text-align:center;color:var(--muted)}`,
    `button:disabled{opacity:.55;cursor:not-allowed}`,
    `@media(max-width:1100px){.table-row{grid-template-columns:1.2fr 0.9fr 0.7fr 0.8fr 1.3fr 0.9fr}}`,
    `@media(max-width:768px){.dashboard h1{font-size:23px}.cards{grid-template-columns:repeat(2,1fr);gap:10px;margin-top:14px}.cards article{padding:14px;gap:5px}.cards span{font-size:12px}.cards strong{font-size:21px}.customer-section{margin-top:14px;padding:14px}.search-bar{flex-wrap:wrap}.search-bar input{min-width:100%}.search-bar button{flex:1;min-height:44px}.customer-table{border:0;overflow:visible}.table-head{display:none}.table-row{grid-template-columns:1fr auto;gap:6px 12px;padding:14px;border:1px solid var(--border);border-radius:12px;margin-bottom:10px;background:#fff;box-shadow:var(--shadow-sm)}.table-row:last-child{border-bottom:1px solid var(--border);margin-bottom:0}.table-row>span:nth-child(1){grid-column:1;grid-row:1}.table-row>span.amount{grid-column:2;grid-row:1;text-align:right;font-size:16px;align-self:start}.table-row>span:nth-child(2){grid-column:1;grid-row:2;color:var(--muted);font-size:13px}.table-row>span:nth-child(3),.table-row>span:nth-child(4){display:inline-block;font-size:13px;color:var(--muted)}.table-row>span:nth-child(3){grid-column:1;grid-row:3}.table-row>span:nth-child(4){grid-column:2;grid-row:3;text-align:right}.table-row span.row-actions{grid-column:1 / -1;grid-row:4;margin-top:6px;display:flex;gap:8px}.row-actions button{flex:1;min-height:44px;font-size:14px;padding:8px 12px}.row-actions input{flex:1;height:44px;min-width:80px}}`
  ]
})
export class DashboardPageComponent implements OnInit {
  private auth = inject(AuthService);
  private api = inject(DeliveryService);
  private cdr = inject(ChangeDetectorRef);

  supplierName = this.auth.getSupplier()?.full_name || 'Supplier';
  data: DashboardData | null = null;
  customers: DashboardCustomer[] = [];
  loading = true;
  searchText = '';
  appliedSearch = '';
  deliveryFilter: 'all' | 'distributed' | 'pending' = 'all';
  message = '';
  busyId = '';
  adjustingId = '';
  adjustQuantity = 1;

  get distributedCount(): number {
    return this.customers.filter(c => c.distributed_today).length;
  }

  get pendingCount(): number {
    return this.customers.filter(c => !c.distributed_today).length;
  }

  get filteredCustomers(): DashboardCustomer[] {
    if (this.deliveryFilter === 'distributed') {
      return this.customers.filter(c => c.distributed_today);
    }
    if (this.deliveryFilter === 'pending') {
      return this.customers.filter(c => !c.distributed_today);
    }
    return this.customers;
  }

  ngOnInit(): void {
    this.load();
  }

  onSearch(event: Event): void {
    event.preventDefault();
    this.appliedSearch = this.searchText.trim();
    this.load();
  }

  clearSearch(): void {
    this.searchText = '';
    this.appliedSearch = '';
    this.load();
  }

  load(quiet = false): void {
    const cached = !this.appliedSearch ? this.api.getCachedDashboard() : null;
    if (cached && !quiet) {
      this.data = cached;
      this.customers = cached.customers || [];
      this.loading = false;
    } else if (!quiet) {
      this.loading = true;
    }
    this.api.dashboard(this.appliedSearch).subscribe({
      next: result => {
        this.data = result.data;
        this.customers = result.data?.customers || [];
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        if (!cached && !quiet) {
          this.data = null;
          this.customers = [];
          this.message = 'Unable to load dashboard customers.';
        }
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  private applyDeliveryUpdate(customer: DashboardCustomer, record: { quantity: number; amount: number }, distributedToday = true): void {
    const qtyDelta = Number((record.quantity - (customer.today_quantity || 0)).toFixed(3));
    const amtDelta = Number((record.amount - (customer.today_amount || 0)).toFixed(2));
    const newTotal = Math.max(Number((customer.total_amount + amtDelta).toFixed(2)), 0);
    const netDiff = Number((newTotal - customer.paid_amount).toFixed(2));
    const newDue = Math.max(netDiff, 0);
    const newAdvance = Math.max(-netDiff, 0);
    const dueDelta = Number((newDue - customer.outstanding_amount).toFixed(2));
    const updatedRow: DashboardCustomer = {
      ...customer,
      today_quantity: record.quantity,
      today_amount: record.amount,
      distributed_today: distributedToday,
      total_amount: newTotal,
      outstanding_amount: newDue,
      advance_amount: newAdvance
    };
    this.customers = this.customers.map(c => c.id === customer.id ? updatedRow : c);
    if (this.data) {
      this.data = {
        ...this.data,
        today_delivery_liters: Math.max(Number((this.data.today_delivery_liters + qtyDelta).toFixed(3)), 0),
        today_sales: Math.max(Number((this.data.today_sales + amtDelta).toFixed(2)), 0),
        outstanding: Math.max(Number((this.data.outstanding + dueDelta).toFixed(2)), 0),
        customers: this.data.customers.map(c => c.id === customer.id ? updatedRow : c)
      };
      if (!this.appliedSearch) {
        this.api.setCachedDashboard(this.data);
      }
    }
  }

  distribute(customer: DashboardCustomer): void {
    if (customer.distributed_today) {
      const confirmed = window.confirm(
        `Are you sure you want to remove today's distribution (${customer.today_quantity} L / ₹${customer.today_amount.toFixed(2)}) for ${customer.name}?`
      );
      if (!confirmed) return;
      this.busyId = customer.id;
      this.message = '';
      this.api.undoToday(customer.id).subscribe({
        next: () => {
          this.busyId = '';
          this.applyDeliveryUpdate(customer, { quantity: 0, amount: 0 }, false);
          this.message = `Removed today's distribution for ${customer.name}.`;
          this.cdr.markForCheck();
        },
        error: err => {
          this.busyId = '';
          this.message = err.error?.message || "Unable to remove today's distribution.";
          this.cdr.markForCheck();
        }
      });
      return;
    }

    this.busyId = customer.id;
    this.message = '';
    this.api.distribute(customer.id).subscribe({
      next: result => {
        this.busyId = '';
        if (result.data) this.applyDeliveryUpdate(customer, result.data, true);
        this.message = `${customer.name} marked as distributed for today.`;
        this.cdr.markForCheck();
      },
      error: err => {
        this.busyId = '';
        this.message = err.error?.message || 'Unable to mark as distributed.';
        this.cdr.markForCheck();
      }
    });
  }

  startAdjust(customer: DashboardCustomer): void {
    this.adjustingId = customer.id;
    this.adjustQuantity = customer.today_quantity || customer.default_quantity || 1;
  }

  cancelAdjust(): void {
    this.adjustingId = '';
  }

  saveAdjust(customer: DashboardCustomer): void {
    const quantity = Number(this.adjustQuantity);
    if (!quantity || quantity <= 0) {
      this.message = 'Enter a valid milk quantity.';
      return;
    }
    this.busyId = customer.id;
    this.message = '';
    this.api.adjust(customer.id, quantity).subscribe({
      next: result => {
        this.busyId = '';
        this.adjustingId = '';
        if (result.data) this.applyDeliveryUpdate(customer, result.data);
        this.message = `${customer.name}'s quantity updated to ${quantity} L.`;
        this.cdr.markForCheck();
      },
      error: err => {
        this.busyId = '';
        this.message = err.error?.message || 'Unable to adjust quantity.';
        this.cdr.markForCheck();
      }
    });
  }
}
