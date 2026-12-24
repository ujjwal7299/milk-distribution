import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DeliveryRecord, DeliveryService } from '../services/delivery.service';

@Component({
  selector: 'app-deliveries-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="feature-page">
      <h1>Daily Deliveries</h1>
      <p>Milk distributed today from the dashboard.</p>
      <div class="loading" *ngIf="loading">Loading deliveries…</div>
      <div class="empty" *ngIf="!loading && deliveries.length === 0">No milk has been distributed today.</div>
      <div class="list" *ngIf="!loading && deliveries.length > 0">
        <div class="row head"><strong>Customer</strong><strong>Milk</strong><strong>Quantity</strong><strong>Amount</strong></div>
        <div class="row" *ngFor="let row of deliveries">
          <span>{{row.customer_name}}</span>
          <span>{{row.milk_type}}</span>
          <span>{{row.quantity | number:'1.0-3'}} L</span>
          <span>₹{{row.amount | number:'1.2-2'}}</span>
        </div>
      </div>
    </div>`,
  styles: [
    `.feature-page h1{margin:0 0 6px;letter-spacing:-0.015em}.feature-page p{color:var(--muted);margin:0 0 18px}`,
    `.list{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;box-shadow:var(--shadow-sm)}`,
    `.row{display:grid;grid-template-columns:1.5fr 1fr 1fr 1fr;gap:12px;padding:13px 16px;border-bottom:1px solid #edf2ef}`,
    `.row:last-child{border-bottom:0}.head{background:var(--surface-muted);color:var(--muted);font-size:13px}`,
    `.loading,.empty{padding:24px;color:var(--muted)}`,
    `@media(max-width:640px){.feature-page h1{font-size:23px}.list{background:transparent;border:0;box-shadow:none;display:grid;gap:10px}.head{display:none}.row{grid-template-columns:1fr auto;gap:4px 12px;background:white;border:1px solid var(--border);border-radius:12px;padding:14px;box-shadow:var(--shadow-sm)}.row:last-child{border-bottom:1px solid var(--border)}.row span:nth-child(1){font-weight:700;grid-column:1;grid-row:1}.row span:nth-child(2){color:var(--muted);font-size:13px;grid-column:1;grid-row:2}.row span:nth-child(3){grid-column:2;grid-row:1;text-align:right;font-size:14px}.row span:nth-child(4){grid-column:2;grid-row:2;text-align:right;font-weight:700;color:var(--brand)}}`
  ]
})
export class DeliveriesPageComponent implements OnInit {
  private api = inject(DeliveryService);
  private cdr = inject(ChangeDetectorRef);
  deliveries: DeliveryRecord[] = [];
  loading = true;

  ngOnInit(): void {
    const cached = this.api.getCachedDeliveries();
    if (cached) {
      this.deliveries = cached;
      this.loading = false;
    }
    this.api.list().subscribe({
      next: result => {
        this.deliveries = result.data || [];
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        if (!cached) this.deliveries = [];
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }
}
