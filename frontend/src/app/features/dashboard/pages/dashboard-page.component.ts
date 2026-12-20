import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../auth/services/auth.service';
import { DashboardCustomer, DashboardData, DeliveryService } from '../../deliveries/services/delivery.service';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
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

      <div class="actions">
        <button type="button" routerLink="/customers">+ Add customer</button>
        <button type="button" routerLink="/deliveries">Daily delivery</button>
        <button type="button" routerLink="/payments">Add payment</button>
        <button type="button" routerLink="/billing">Generate bill</button>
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
        <p class="feedback" *ngIf="message">{{message}}</p>

        <div class="loading" *ngIf="loading">Loading customers…</div>
        <div class="empty" *ngIf="!loading && customers.length === 0">No customers found.</div>
        <div class="customer-table" *ngIf="!loading && customers.length > 0">
          <div class="table-row table-head">
            <strong>Name</strong>
            <strong>Mobile</strong>
            <strong>Milk</strong>
            <strong>Daily milk</strong>
            <strong>Actions</strong>
            <strong>Remaining amount</strong>
          </div>
          <div class="table-row" *ngFor="let customer of customers">
            <span>
              <strong>{{customer.name}}</strong>
              <small *ngIf="customer.distributed_today">Distributed today {{customer.today_quantity | number:'1.0-3'}} L</small>
            </span>
            <span>{{customer.mobile}}</span>
            <span>{{customer.milk_type}}</span>
            <span>{{customer.default_quantity | number:'1.0-3'}} L</span>
            <span class="row-actions">
              <ng-container *ngIf="adjustingId !== customer.id; else adjustForm">
                <button type="button" class="primary" [disabled]="busyId === customer.id || customer.status !== 'active' || customer.distributed_today" (click)="distribute(customer)">
                  {{customer.distributed_today ? 'Distributed' : 'Distribute'}}
                </button>
                <button type="button" title="Adjust today's quantity" [disabled]="busyId === customer.id || customer.status !== 'active'" (click)="startAdjust(customer)">Adjust</button>
              </ng-container>
              <ng-template #adjustForm>
                <input type="number" min="0.1" step="0.25" [(ngModel)]="adjustQuantity" [ngModelOptions]="{standalone: true}">
                <button type="button" class="primary" [disabled]="busyId === customer.id" (click)="saveAdjust(customer)">Save</button>
                <button type="button" (click)="cancelAdjust()">Cancel</button>
              </ng-template>
            </span>
            <span class="amount" [class.due-text]="customer.outstanding_amount > 0">
              ₹{{customer.outstanding_amount | number:'1.2-2'}}
            </span>
          </div>
        </div>
      </section>
    </div>`,
  styles: [
    `.dashboard h1{margin:0 0 6px}.dashboard p{color:#6b7972}`,
    `.cards{display:grid;grid-template-columns:repeat(4,minmax(160px,1fr));gap:16px;margin-top:24px}`,
    `.cards article{background:white;border:1px solid #e2e9e5;border-radius:12px;padding:20px;display:grid;gap:12px}`,
    `.cards span{color:#66736d}.cards strong{font-size:28px}`,
    `.actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:24px}`,
    `.actions button,.section-header button,.search-bar button,.row-actions button{border:1px solid #d6e1db;background:white;border-radius:8px;padding:10px 14px;color:#1d7554;font-weight:700;cursor:pointer;min-height:42px}`,
    `.primary{border:0 !important;background:#1d7554 !important;color:white !important}`,
    `.customer-section{margin-top:24px;background:white;border:1px solid #e2e9e5;border-radius:12px;padding:18px}`,
    `.section-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}.section-header h2{margin:0}.section-header p{margin:4px 0 0}`,
    `.search-bar{display:flex;gap:8px;margin-bottom:14px}.search-bar input{flex:1;height:44px;border:1px solid #d7e0db;border-radius:8px;padding:0 12px}`,
    `.feedback{color:#1d7554;margin:0 0 12px}.customer-table{border:1px solid #edf1ef;border-radius:8px;overflow:auto}`,
    `.table-row{width:100%;display:grid;grid-template-columns:1.2fr 0.9fr 0.6fr 0.75fr minmax(172px,1.25fr) 0.95fr;align-items:center;gap:12px;padding:10px 12px;border-bottom:1px solid #edf1ef}`,
    `.table-row:last-child{border-bottom:0}.table-head{background:#f7faf8;color:#66736d}.table-row span{display:grid;gap:4px}.table-row small{color:#1d7554;font-size:12px}`,
    `.table-row span.row-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.row-actions button{padding:6px 10px;font-size:13px;white-space:nowrap;flex:0 0 auto;min-height:36px}.row-actions input{width:72px;height:36px;border:1px solid #d7e0db;border-radius:8px;padding:0 8px}`,
    `.amount{font-weight:800;text-align:right}.due-text{color:#a83a3a !important}.loading,.empty{padding:24px;text-align:center;color:#748078}`,
    `button:disabled{opacity:.55;cursor:not-allowed}`,
    `@media(max-width:1100px){.table-row{grid-template-columns:1.2fr 0.9fr 0.7fr 0.8fr 1.3fr 0.9fr}}`,
    `@media(max-width:768px){.dashboard h1{font-size:24px}.cards{grid-template-columns:repeat(2,1fr);gap:10px;margin-top:16px}.cards article{padding:14px;gap:6px}.cards span{font-size:13px}.cards strong{font-size:22px}.actions{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-top:16px}.actions button{width:100%;padding:10px 8px;font-size:13px;min-height:44px}.customer-section{margin-top:16px;padding:14px}.search-bar{flex-wrap:wrap}.search-bar input{min-width:100%}.search-bar button{flex:1;min-height:44px}.customer-table{border:0;overflow:visible}.table-head{display:none}.table-row{grid-template-columns:1fr auto;gap:6px 12px;padding:14px;border:1px solid #e2e9e5;border-radius:10px;margin-bottom:10px;background:#fff}.table-row:last-child{border-bottom:1px solid #e2e9e5;margin-bottom:0}.table-row>span:nth-child(1){grid-column:1;grid-row:1}.table-row>span.amount{grid-column:2;grid-row:1;text-align:right;font-size:16px;align-self:start}.table-row>span:nth-child(2){grid-column:1;grid-row:2;color:#66736d;font-size:13px}.table-row>span:nth-child(3),.table-row>span:nth-child(4){display:inline-block;font-size:13px;color:#526159}.table-row>span:nth-child(3){grid-column:1;grid-row:3}.table-row>span:nth-child(4){grid-column:2;grid-row:3;text-align:right}.table-row span.row-actions{grid-column:1 / -1;grid-row:4;margin-top:6px;display:flex;gap:8px}.row-actions button{flex:1;min-height:44px;font-size:14px;padding:8px 12px}.row-actions input{flex:1;height:44px;min-width:80px}}`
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
  message = '';
  busyId = '';
  adjustingId = '';
  adjustQuantity = 1;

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

  private applyDeliveryUpdate(customer: DashboardCustomer, record: { quantity: number; amount: number }): void {
    const qtyDelta = Number((record.quantity - (customer.today_quantity || 0)).toFixed(3));
    const amtDelta = Number((record.amount - (customer.today_amount || 0)).toFixed(2));
    const newTotal = Number((customer.total_amount + amtDelta).toFixed(2));
    const newDue = Math.max(Number((customer.outstanding_amount + amtDelta).toFixed(2)), 0);
    const updatedRow: DashboardCustomer = {
      ...customer,
      today_quantity: record.quantity,
      today_amount: record.amount,
      distributed_today: true,
      total_amount: newTotal,
      outstanding_amount: newDue
    };
    this.customers = this.customers.map(c => c.id === customer.id ? updatedRow : c);
    if (this.data) {
      this.data = {
        ...this.data,
        today_delivery_liters: Number((this.data.today_delivery_liters + qtyDelta).toFixed(3)),
        today_sales: Number((this.data.today_sales + amtDelta).toFixed(2)),
        outstanding: Math.max(Number((this.data.outstanding + amtDelta).toFixed(2)), 0),
        customers: this.data.customers.map(c => c.id === customer.id ? updatedRow : c)
      };
      if (!this.appliedSearch) {
        this.api.setCachedDashboard(this.data);
      }
    }
  }

  distribute(customer: DashboardCustomer): void {
    this.busyId = customer.id;
    this.message = '';
    this.api.distribute(customer.id).subscribe({
      next: result => {
        this.busyId = '';
        if (result.data) this.applyDeliveryUpdate(customer, result.data);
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
