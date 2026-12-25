import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService, AdminSupplierItem } from '../services/admin.service';
import { RechargeRequestItem } from '../../subscription/services/subscription.service';

@Component({
  selector: 'app-admin-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <div>
        <h1>Admin — Suppliers &amp; Payments</h1>
        <p>Verify UPI recharge requests and manage supplier access.</p>
      </div>
      <button type="button" class="refresh-btn" (click)="loadAll()" [disabled]="loading()">
        {{loading() ? 'Refreshing…' : 'Refresh'}}
      </button>
    </div>

    <div class="summary-grid">
      <article class="summary-card">
        <span>Pending Approvals</span>
        <strong>{{pendingCount}}</strong>
      </article>
      <article class="summary-card">
        <span>Active Suppliers</span>
        <strong class="active-text">{{activeCount}}</strong>
      </article>
      <article class="summary-card">
        <span>Total Suppliers</span>
        <strong>{{suppliers().length}}</strong>
      </article>
    </div>

    <p class="feedback" *ngIf="feedback()">{{feedback()}}</p>
    <p class="error" *ngIf="error()">{{error()}}</p>

    <section class="card">
      <div class="section-head">
        <h2>Recharge Requests</h2>
        <div class="filters">
          <select [(ngModel)]="statusFilter" (ngModelChange)="loadRecharges()">
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="all">All</option>
          </select>
          <input type="search" [(ngModel)]="rechargeSearch" (keyup.enter)="loadRecharges()" placeholder="Search UTR / mobile / name">
        </div>
      </div>

      <p class="empty" *ngIf="!recharges().length">No {{statusFilter === 'all' ? '' : statusFilter}} recharge requests.</p>

      <div class="list" *ngIf="recharges().length">
        <div class="item-row" *ngFor="let req of recharges()">
          <div class="item-info">
            <strong>{{req.supplier_name || req.email}} <small *ngIf="req.business_name">({{req.business_name}})</small></strong>
            <span>{{req.mobile}} · {{req.email}}</span>
            <span>
              UTR: <code>{{req.utr_number}}</code> ·
              Amount: <strong>₹{{req.amount}}</strong> ·
              Plan: <strong>{{req.months || 1}} mo ({{req.plan_days || '-'}} days)</strong> ·
              {{req.created_at | date:'dd MMM, h:mm a'}}
            </span>
            <small class="note" *ngIf="req.admin_note">Note: {{req.admin_note}}</small>
          </div>
          <div class="item-actions" *ngIf="req.status === 'pending'; else statusBadge">
            <button type="button" class="approve-btn" [disabled]="busyId() === req.id" (click)="approve(req)">Approve</button>
            <button type="button" class="reject-btn" [disabled]="busyId() === req.id" (click)="reject(req)">Reject</button>
          </div>
          <ng-template #statusBadge>
            <span class="badge" [class]="req.status">{{req.status | titlecase}}</span>
          </ng-template>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="section-head">
        <h2>Suppliers ({{suppliers().length}})</h2>
        <div class="filters">
          <input type="search" [(ngModel)]="supplierSearch" (keyup.enter)="loadSuppliers()" placeholder="Search name, mobile or email">
          <button type="button" class="refresh-btn" (click)="loadSuppliers()">Search</button>
        </div>
      </div>

      <p class="empty" *ngIf="!suppliers().length">No suppliers registered yet.</p>

      <div class="list" *ngIf="suppliers().length">
        <div class="item-row" *ngFor="let sup of suppliers()">
          <div class="item-info">
            <strong>{{sup.full_name}} <small *ngIf="sup.business_name">({{sup.business_name}})</small></strong>
            <span>{{sup.mobile_number}} · {{sup.email}}</span>
            <span>
              Plan: <strong class="status-text" [class]="sup.subscription_status">{{sup.subscription_status | titlecase}}</strong>
              <ng-container *ngIf="sup.remaining_days"> · <strong>{{sup.remaining_days}} day(s) left</strong></ng-container>
              <ng-container *ngIf="sup.subscription_expires_at"> · Expires {{sup.subscription_expires_at | date:'dd MMM yyyy'}}</ng-container>
            </span>
          </div>
          <div class="item-actions">
            <button type="button" class="refresh-btn" (click)="selectedSupplier.set(sup)">Details</button>
            <button type="button" class="approve-btn" [disabled]="busyId() === sup.id" (click)="activate(sup)">Activate Plan</button>
            <button
              *ngIf="sup.subscription_status === 'active' || sup.subscription_status === 'trial'"
              type="button"
              class="reject-btn"
              [disabled]="busyId() === sup.id"
              (click)="deactivate(sup)"
            >
              Deactivate
            </button>
          </div>
        </div>
      </div>
    </section>

    <div class="modal-backdrop" *ngIf="selectedSupplier() as sup" (click)="selectedSupplier.set(null)">
      <div class="modal" (click)="$event.stopPropagation()">
        <div class="modal-head">
          <div>
            <h2>{{sup.full_name}}</h2>
            <p *ngIf="sup.business_name">{{sup.business_name}}</p>
          </div>
          <button type="button" class="close-btn" (click)="selectedSupplier.set(null)" aria-label="Close">×</button>
        </div>
        <div class="detail-grid">
          <div><span>Email</span><strong>{{sup.email}}</strong></div>
          <div><span>Mobile</span><strong>{{sup.mobile_number}}</strong></div>
          <div><span>Business</span><strong>{{sup.business_name || '—'}}</strong></div>
          <div><span>Account status</span><strong>{{sup.account_status | titlecase}}</strong></div>
          <div><span>Plan status</span><strong class="status-text" [class]="sup.subscription_status">{{sup.subscription_status | titlecase}}</strong></div>
          <div><span>Remaining days</span><strong>{{sup.remaining_days ?? 0}} day(s)</strong></div>
          <div><span>Valid until</span><strong>{{sup.subscription_expires_at ? (sup.subscription_expires_at | date:'dd MMM yyyy, h:mm a') : '—'}}</strong></div>
          <div><span>Joined on</span><strong>{{sup.created_at ? (sup.created_at | date:'dd MMM yyyy, h:mm a') : '—'}}</strong></div>
          <div class="full"><span>Address</span><strong>{{formatLocation(sup) || '—'}}</strong></div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .page-header{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
    .page-header h1{margin:0;letter-spacing:-0.015em}.page-header p{margin:4px 0 0;color:var(--muted)}
    .refresh-btn{border:1px solid var(--border-strong);background:var(--surface);color:var(--brand);border-radius:10px;padding:9px 14px;font-weight:700;cursor:pointer;min-height:42px}
    .summary-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin:18px 0}
    .summary-card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:18px;display:grid;gap:6px;box-shadow:var(--shadow-sm)}
    .summary-card span{color:var(--muted);font-size:13px}.summary-card strong{font-size:26px}.active-text{color:var(--brand)}
    .card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:20px;margin-top:16px;box-shadow:var(--shadow-sm)}
    .section-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px}
    .section-head h2{margin:0}
    .filters{display:flex;gap:8px;flex-wrap:wrap}
    .filters input,.filters select{height:40px;border:1px solid var(--border-strong);border-radius:10px;padding:0 12px;background:var(--surface-muted);color:var(--text)}
    .list{display:grid;gap:10px}
    .item-row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px;border:1px solid var(--border);border-radius:12px;background:var(--surface-muted);flex-wrap:wrap}
    .item-info{display:grid;gap:4px}.item-info span{color:var(--muted);font-size:13px}.item-info small{font-weight:500;color:var(--muted)}
    code{background:var(--surface);border:1px solid var(--border);padding:2px 6px;border-radius:6px}
    .item-actions{display:flex;gap:8px;flex-wrap:wrap}
    .approve-btn{border:0;border-radius:10px;background:var(--brand);color:#fff;padding:9px 14px;font-weight:700;cursor:pointer;min-height:40px}
    .reject-btn{border:1px solid var(--danger);background:var(--danger-soft);color:var(--danger);border-radius:10px;padding:9px 14px;font-weight:700;cursor:pointer;min-height:40px}
    .approve-btn:disabled,.reject-btn:disabled{opacity:.55;cursor:not-allowed}
    .badge{padding:5px 10px;border-radius:999px;font-size:12px;font-weight:700}
    .badge.approved,.status-text.active{color:var(--brand)}
    .badge.rejected,.status-text.expired{color:var(--danger)}
    .status-text.pending,.status-text.trial{color:#b45309}
    .feedback{background:var(--brand-soft);color:var(--brand);padding:10px 12px;border-radius:10px}
    .error{background:var(--danger-soft);color:var(--danger);padding:10px 12px;border-radius:10px}
    .empty{color:var(--muted);margin:8px 0 0}
    .modal-backdrop{position:fixed;inset:0;background:rgba(15,36,28,.5);backdrop-filter:blur(3px);display:grid;place-items:center;padding:14px;z-index:60}
    .modal{width:min(620px,95vw);max-height:88vh;overflow-y:auto;background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:22px;box-shadow:var(--shadow-md)}
    .modal-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:16px}
    .modal-head h2{margin:0}.modal-head p{margin:4px 0 0;color:var(--muted);font-size:14px}
    .close-btn{border:0;background:var(--surface-muted);color:var(--text);border-radius:8px;width:36px;height:36px;font-size:20px;cursor:pointer}
    .detail-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    .detail-grid div{background:var(--surface-muted);border:1px solid var(--border);border-radius:10px;padding:10px 12px;display:grid;gap:3px}
    .detail-grid div.full{grid-column:1/-1}
    .detail-grid span{font-size:12px;color:var(--muted)}.detail-grid strong{font-size:14px;word-break:break-word}
    @media(max-width:768px){.summary-grid{grid-template-columns:1fr 1fr}.summary-grid article:last-child{grid-column:1/-1}.item-actions{width:100%}.item-actions button{flex:1}.detail-grid{grid-template-columns:1fr}}
  `]
})
export class AdminPageComponent implements OnInit {
  private api = inject(AdminService);

  recharges = signal<RechargeRequestItem[]>([]);
  suppliers = signal<AdminSupplierItem[]>([]);
  selectedSupplier = signal<AdminSupplierItem | null>(null);
  loading = signal(false);
  busyId = signal('');
  feedback = signal('');
  error = signal('');

  statusFilter = 'pending';
  rechargeSearch = '';
  supplierSearch = '';

  get pendingCount(): number {
    return this.recharges().filter(r => r.status === 'pending').length;
  }

  get activeCount(): number {
    return this.suppliers().filter(s => s.subscription_status === 'active' || s.subscription_status === 'trial').length;
  }

  formatLocation(sup: AdminSupplierItem): string {
    return [sup.address, sup.city, sup.state].filter(Boolean).join(', ');
  }

  ngOnInit(): void {
    this.loadAll();
  }

  loadAll(): void {
    this.loadRecharges();
    this.loadSuppliers();
  }

  loadRecharges(): void {
    this.loading.set(true);
    this.api.listRecharges(this.statusFilter, this.rechargeSearch).subscribe({
      next: res => {
        this.recharges.set(res.data || []);
        this.loading.set(false);
      },
      error: err => {
        this.error.set(err.error?.message || 'Unable to load recharge requests.');
        this.loading.set(false);
      }
    });
  }

  loadSuppliers(): void {
    this.api.listSuppliers(this.supplierSearch).subscribe({
      next: res => this.suppliers.set(res.data || []),
      error: err => this.error.set(err.error?.message || 'Unable to load suppliers.')
    });
  }

  approve(req: RechargeRequestItem): void {
    this.busyId.set(req.id);
    this.feedback.set('');
    this.error.set('');
    this.api.approveRecharge(req.id).subscribe({
      next: res => {
        this.busyId.set('');
        this.feedback.set(res.message || 'Approved.');
        this.loadAll();
      },
      error: err => {
        this.busyId.set('');
        this.error.set(err.error?.message || 'Unable to approve request.');
      }
    });
  }

  reject(req: RechargeRequestItem): void {
    const reason = window.prompt('Reason for rejecting (optional):', 'UTR not found in UPI statement');
    if (reason === null) return;
    this.busyId.set(req.id);
    this.feedback.set('');
    this.error.set('');
    this.api.rejectRecharge(req.id, reason).subscribe({
      next: res => {
        this.busyId.set('');
        this.feedback.set(res.message || 'Rejected.');
        this.loadRecharges();
      },
      error: err => {
        this.busyId.set('');
        this.error.set(err.error?.message || 'Unable to reject request.');
      }
    });
  }

  activate(sup: AdminSupplierItem): void {
    const input = window.prompt(`Activate ${sup.full_name} for how many days? (leave blank for default plan days)`, '');
    if (input === null) return;
    const trimmed = input.trim();
    const customDays = trimmed ? Number(trimmed) : undefined;
    if (customDays !== undefined && (!Number.isInteger(customDays) || customDays < 1 || customDays > 3650)) {
      this.error.set('Enter a valid number of days between 1 and 3650.');
      return;
    }
    this.busyId.set(sup.id);
    this.feedback.set('');
    this.error.set('');
    this.api.activateSupplier(sup.id, customDays).subscribe({
      next: res => {
        this.busyId.set('');
        this.feedback.set(res.message || 'Supplier activated.');
        if (this.selectedSupplier()?.id === sup.id && res.data) {
          this.selectedSupplier.set(res.data);
        }
        this.loadSuppliers();
      },
      error: err => {
        this.busyId.set('');
        this.error.set(err.error?.message || 'Unable to activate supplier.');
      }
    });
  }

  deactivate(sup: AdminSupplierItem): void {
    if (!window.confirm(`Deactivate subscription for ${sup.full_name}?`)) return;
    this.busyId.set(sup.id);
    this.feedback.set('');
    this.error.set('');
    this.api.deactivateSupplier(sup.id).subscribe({
      next: res => {
        this.busyId.set('');
        this.feedback.set(res.message || 'Supplier deactivated.');
        if (this.selectedSupplier()?.id === sup.id && res.data) {
          this.selectedSupplier.set(res.data);
        }
        this.loadSuppliers();
      },
      error: err => {
        this.busyId.set('');
        this.error.set(err.error?.message || 'Unable to deactivate supplier.');
      }
    });
  }
}
