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
        <h1>Admin Console</h1>
        <p>Verify UPI payments, monitor expiries, and manage supplier accounts.</p>
      </div>
      <button type="button" class="refresh-btn" (click)="loadAll()" [disabled]="loading()">
        {{loading() ? 'Refreshing…' : '↻ Refresh'}}
      </button>
    </div>

    <div class="kpi-grid">
      <button type="button" class="kpi-card pending-kpi" (click)="openPending()">
        <span>Pending Approvals</span>
        <strong>{{pendingCount}}</strong>
        <small>Tap to review UTRs</small>
      </button>
      <button type="button" class="kpi-card active-kpi" (click)="openSuppliers('active')">
        <span>Active &amp; Trial</span>
        <strong>{{activeOnlyCount + trialCount}}</strong>
        <small>{{activeOnlyCount}} paid · {{trialCount}} trial</small>
      </button>
      <button type="button" class="kpi-card warn-kpi" (click)="openSuppliers('expiring')">
        <span>Expiring Soon (≤ 3d)</span>
        <strong>{{expiringSoonCount}}</strong>
        <small>Tap to view expiring</small>
      </button>
      <div class="kpi-card rev-kpi">
        <span>This Month Revenue</span>
        <strong>₹{{monthlyRevenue | number:'1.0-0'}}</strong>
        <small>{{currentMonthLabel}} · {{monthlyApprovedCount}} recharge(s)</small>
      </div>
    </div>

    <p class="feedback" *ngIf="feedback()">{{feedback()}}</p>
    <p class="error" *ngIf="error()">{{error()}}</p>

    <div class="admin-tabs" role="tablist">
      <button type="button" class="tab-btn" [class.active]="activeTab === 'recharges'" (click)="activeTab = 'recharges'">
        Recharge Requests
        <span class="count-pill" *ngIf="pendingCount > 0">{{pendingCount}}</span>
      </button>
      <button type="button" class="tab-btn" [class.active]="activeTab === 'suppliers'" (click)="activeTab = 'suppliers'">
        Suppliers ({{suppliers().length}})
      </button>
    </div>

    <section class="card" *ngIf="activeTab === 'recharges'">
      <div class="section-head">
        <div class="pill-row">
          <button
            type="button"
            *ngFor="let st of ['pending', 'approved', 'rejected', 'all']"
            class="filter-pill"
            [class.active]="statusFilter === st"
            (click)="setStatusFilter(st)"
          >
            {{st | titlecase}}
          </button>
        </div>
        <div class="search-wrap">
          <input type="search" [(ngModel)]="rechargeSearch" (keyup.enter)="loadRecharges()" placeholder="Search UTR, name or mobile">
          <button type="button" class="refresh-btn" (click)="loadRecharges()">Search</button>
        </div>
      </div>

      <p class="empty" *ngIf="!visibleRecharges.length">No {{statusFilter === 'all' ? '' : statusFilter}} recharge requests.</p>

      <div class="list" *ngIf="visibleRecharges.length">
        <div class="item-row" *ngFor="let req of visibleRecharges">
          <div class="item-info">
            <div class="title-line">
              <strong>{{req.supplier_name || req.email}}</strong>
              <span class="sub-tag" *ngIf="req.business_name">{{req.business_name}}</span>
              <span class="badge" [class]="req.status">{{req.status | titlecase}}</span>
            </div>
            <span class="meta-line">
              <a class="inline-link" [href]="'tel:' + req.mobile">{{req.mobile}}</a> · {{req.email}}
            </span>
            <div class="utr-line">
              <span>UTR: <code>{{req.utr_number}}</code></span>
              <button type="button" class="copy-utr" (click)="copyUtr(req.utr_number)">
                {{copiedUtr() === req.utr_number ? 'Copied!' : 'Copy UTR'}}
              </button>
              <span class="amt-chip">₹{{req.amount}}</span>
              <span class="dur-chip">{{req.months || 1}} mo · {{req.plan_days || '-'}}d</span>
              <span class="date-text">{{req.created_at | date:'dd MMM, h:mm a'}}</span>
            </div>
            <small class="note" *ngIf="req.admin_note">Note: {{req.admin_note}}</small>
          </div>
          <div class="item-actions" *ngIf="req.status === 'pending'">
            <button type="button" class="approve-btn" [disabled]="busyId() === req.id" (click)="approve(req)">Approve</button>
            <button type="button" class="reject-btn" [disabled]="busyId() === req.id" (click)="reject(req)">Reject</button>
          </div>
        </div>
      </div>
    </section>

    <section class="card" *ngIf="activeTab === 'suppliers'">
      <div class="section-head">
        <div class="pill-row">
          <button
            type="button"
            *ngFor="let f of supplierFilters"
            class="filter-pill"
            [class.active]="supplierFilter === f.id"
            (click)="supplierFilter = f.id"
          >
            {{f.label}}
          </button>
        </div>
        <div class="search-wrap">
          <input type="search" [(ngModel)]="supplierSearch" (keyup.enter)="loadSuppliers()" placeholder="Search name, mobile or email">
          <button type="button" class="refresh-btn" (click)="loadSuppliers()">Search</button>
        </div>
      </div>

      <p class="empty" *ngIf="!filteredSuppliers.length">No suppliers match this filter.</p>

      <div class="list" *ngIf="filteredSuppliers.length">
        <div class="item-row" *ngFor="let sup of filteredSuppliers">
          <div class="item-info">
            <div class="title-line">
              <strong>{{sup.full_name}}</strong>
              <span class="sub-tag" *ngIf="sup.business_name">{{sup.business_name}}</span>
              <span class="badge" [class]="sup.subscription_status">{{sup.subscription_status | titlecase}}</span>
              <span class="badge suspended" *ngIf="sup.account_status !== 'active'">Suspended</span>
            </div>
            <span class="meta-line">
              <a class="inline-link" [href]="'tel:' + sup.mobile_number">{{sup.mobile_number}}</a> · {{sup.email}}
            </span>
            <span class="meta-line">
              <ng-container *ngIf="sup.remaining_days"><strong>{{sup.remaining_days}} day(s) left</strong></ng-container>
              <ng-container *ngIf="!sup.remaining_days">0 days left</ng-container>
              <ng-container *ngIf="sup.subscription_expires_at"> · Expires {{sup.subscription_expires_at | date:'dd MMM yyyy'}}</ng-container>
              <ng-container *ngIf="sup.city"> · {{sup.city}}</ng-container>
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
            <button
              type="button"
              class="warn-btn"
              [disabled]="busyId() === sup.id"
              (click)="toggleAccount(sup)"
            >
              {{sup.account_status === 'active' ? 'Suspend' : 'Restore'}}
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
          <div><span>Email</span><strong><a class="inline-link" [href]="'mailto:' + sup.email">{{sup.email}}</a></strong></div>
          <div><span>Mobile</span><strong><a class="inline-link" [href]="'tel:' + sup.mobile_number">{{sup.mobile_number}}</a></strong></div>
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
    .refresh-btn{border:1px solid var(--border-strong);background:var(--surface);color:var(--brand);border-radius:10px;padding:9px 14px;font-weight:700;cursor:pointer;min-height:40px}
    .refresh-btn:hover{background:var(--brand-soft)}
    .kpi-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:18px 0}
    .kpi-card{background:var(--surface);border:1px solid var(--border);border-left:4px solid var(--brand);border-radius:var(--radius);padding:16px;display:grid;gap:4px;text-align:left;cursor:pointer;color:var(--text);box-shadow:var(--shadow-sm)}
    .kpi-card span{color:var(--muted);font-size:12.5px;font-weight:600}.kpi-card strong{font-size:26px;line-height:1.1}.kpi-card small{color:var(--muted);font-size:12px}
    .kpi-card.pending-kpi{border-left-color:#d97706}.kpi-card.pending-kpi strong{color:#d97706}
    .kpi-card.active-kpi{border-left-color:var(--brand)}.kpi-card.active-kpi strong{color:var(--brand)}
    .kpi-card.warn-kpi{border-left-color:#dc2626}.kpi-card.warn-kpi strong{color:#dc2626}
    .kpi-card.rev-kpi{border-left-color:#0284c7;cursor:default}.kpi-card.rev-kpi strong{color:#0284c7}
    .admin-tabs{display:flex;gap:10px;margin:8px 0 14px;flex-wrap:wrap}
    .tab-btn{display:inline-flex;align-items:center;gap:8px;border:1px solid var(--border-strong);background:var(--surface);color:var(--text);border-radius:12px;padding:10px 16px;font-weight:700;font-size:14px;cursor:pointer;min-height:44px}
    .tab-btn.active{background:var(--brand);border-color:var(--brand);color:#fff}
    .count-pill{background:#fef3c7;color:#92400e;border-radius:999px;padding:2px 8px;font-size:12px;font-weight:800}
    .card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:18px;box-shadow:var(--shadow-sm)}
    .section-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px}
    .pill-row{display:flex;gap:6px;flex-wrap:wrap}
    .filter-pill{border:1px solid var(--border-strong);background:var(--surface-muted);color:var(--muted);border-radius:999px;padding:6px 12px;font-size:12.5px;font-weight:700;cursor:pointer}
    .filter-pill.active{background:var(--brand-soft);border-color:var(--brand);color:var(--brand)}
    .search-wrap{display:flex;gap:8px;flex-wrap:wrap}
    .search-wrap input{height:40px;min-width:220px;border:1px solid var(--border-strong);border-radius:10px;padding:0 12px;background:var(--surface-muted);color:var(--text)}
    .list{display:grid;gap:10px}
    .item-row{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:14px 16px;border:1px solid var(--border);border-radius:12px;background:var(--surface-muted);flex-wrap:wrap}
    .item-info{display:grid;gap:6px;min-width:0;flex:1}
    .title-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .sub-tag{font-size:12.5px;color:var(--muted);font-weight:600}
    .meta-line{color:var(--muted);font-size:13px}
    .inline-link{color:var(--brand);text-decoration:none;font-weight:650}.inline-link:hover{text-decoration:underline}
    .utr-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px}
    code{background:var(--surface);border:1px solid var(--border);padding:2px 7px;border-radius:6px;font-weight:700}
    .copy-utr{border:1px solid var(--border-strong);background:var(--surface);color:var(--brand);border-radius:6px;padding:3px 8px;font-size:11.5px;font-weight:700;cursor:pointer}
    .amt-chip{background:var(--brand-soft);color:var(--brand);padding:2px 8px;border-radius:999px;font-weight:700;font-size:12px}
    .dur-chip{background:var(--surface);border:1px solid var(--border);padding:2px 8px;border-radius:999px;font-size:12px;font-weight:600}
    .date-text{color:var(--muted);font-size:12px}
    .item-actions{display:flex;gap:8px;flex-wrap:wrap}
    .approve-btn{border:0;border-radius:10px;background:var(--brand);color:#fff;padding:9px 14px;font-weight:700;cursor:pointer;min-height:40px}
    .reject-btn{border:1px solid var(--danger);background:var(--danger-soft);color:var(--danger);border-radius:10px;padding:9px 14px;font-weight:700;cursor:pointer;min-height:40px}
    .warn-btn{border:1px solid #d97706;background:#fef3c7;color:#92400e;border-radius:10px;padding:9px 12px;font-weight:700;cursor:pointer;min-height:40px}
    .approve-btn:disabled,.reject-btn:disabled,.warn-btn:disabled{opacity:.55;cursor:not-allowed}
    .badge{padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:700;background:var(--surface)}
    .badge.approved,.badge.active,.status-text.active{background:var(--brand-soft);color:var(--brand)}
    .badge.rejected,.badge.expired,.badge.suspended,.status-text.expired{background:var(--danger-soft);color:var(--danger)}
    .badge.pending,.badge.trial,.status-text.pending,.status-text.trial{background:#fef3c7;color:#92400e}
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
    @media(max-width:900px){.kpi-grid{grid-template-columns:1fr 1fr}}
    @media(max-width:640px){.search-wrap{width:100%}.search-wrap input{flex:1;min-width:0}.item-actions{width:100%}.item-actions button{flex:1}.detail-grid{grid-template-columns:1fr}}
  `]
})
export class AdminPageComponent implements OnInit {
  private api = inject(AdminService);

  allRecharges = signal<RechargeRequestItem[]>([]);
  suppliers = signal<AdminSupplierItem[]>([]);
  selectedSupplier = signal<AdminSupplierItem | null>(null);
  loading = signal(false);
  busyId = signal('');
  copiedUtr = signal('');
  feedback = signal('');
  error = signal('');

  activeTab: 'recharges' | 'suppliers' = 'recharges';
  statusFilter = 'pending';
  supplierFilter = 'all';
  rechargeSearch = '';
  supplierSearch = '';

  readonly supplierFilters = [
    { id: 'all', label: 'All' },
    { id: 'active', label: 'Active' },
    { id: 'trial', label: 'Trial' },
    { id: 'expiring', label: 'Expiring ≤ 3d' },
    { id: 'expired', label: 'Expired / Pending' },
  ];

  get pendingCount(): number {
    return this.allRecharges().filter(r => r.status === 'pending').length;
  }

  get currentMonthLabel(): string {
    return new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  }

  private isCurrentMonth(iso?: string | null): boolean {
    if (!iso) return false;
    const d = new Date(iso);
    const now = new Date();
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }

  get monthlyApprovedCount(): number {
    return this.allRecharges().filter(
      r => r.status === 'approved' && this.isCurrentMonth(r.reviewed_at || r.created_at)
    ).length;
  }

  get monthlyRevenue(): number {
    return this.allRecharges()
      .filter(r => r.status === 'approved' && this.isCurrentMonth(r.reviewed_at || r.created_at))
      .reduce((sum, r) => sum + Number(r.amount || 0), 0);
  }

  get activeOnlyCount(): number {
    return this.suppliers().filter(s => s.subscription_status === 'active').length;
  }

  get trialCount(): number {
    return this.suppliers().filter(s => s.subscription_status === 'trial').length;
  }

  get expiringSoonCount(): number {
    return this.suppliers().filter(s =>
      (s.subscription_status === 'active' || s.subscription_status === 'trial') &&
      (s.remaining_days ?? 0) > 0 &&
      (s.remaining_days ?? 0) <= 3
    ).length;
  }

  get visibleRecharges(): RechargeRequestItem[] {
    const term = this.rechargeSearch.trim().toLowerCase();
    return this.allRecharges().filter(r => {
      if (this.statusFilter !== 'all' && r.status !== this.statusFilter) return false;
      if (!term) return true;
      return [r.supplier_name, r.mobile, r.email, r.utr_number]
        .some(v => (v || '').toLowerCase().includes(term));
    });
  }

  get filteredSuppliers(): AdminSupplierItem[] {
    return this.suppliers().filter(s => {
      if (this.supplierFilter === 'active') return s.subscription_status === 'active';
      if (this.supplierFilter === 'trial') return s.subscription_status === 'trial';
      if (this.supplierFilter === 'expiring') {
        return (s.subscription_status === 'active' || s.subscription_status === 'trial') &&
          (s.remaining_days ?? 0) > 0 && (s.remaining_days ?? 0) <= 3;
      }
      if (this.supplierFilter === 'expired') {
        return s.subscription_status === 'expired' || s.subscription_status === 'pending';
      }
      return true;
    });
  }

  formatLocation(sup: AdminSupplierItem): string {
    return [sup.address, sup.city, sup.state].filter(Boolean).join(', ');
  }

  ngOnInit(): void {
    this.loadAll();
  }

  openPending(): void {
    this.activeTab = 'recharges';
    this.statusFilter = 'pending';
  }

  openSuppliers(filter: string): void {
    this.activeTab = 'suppliers';
    this.supplierFilter = filter;
  }

  setStatusFilter(status: string): void {
    this.statusFilter = status;
  }

  copyUtr(utr: string): void {
    navigator.clipboard?.writeText(utr);
    this.copiedUtr.set(utr);
    setTimeout(() => this.copiedUtr.set(''), 1800);
  }

  loadAll(): void {
    this.loadRecharges();
    this.loadSuppliers();
  }

  loadRecharges(): void {
    this.loading.set(true);
    this.api.listRecharges('all', this.rechargeSearch).subscribe({
      next: res => {
        this.allRecharges.set(res.data || []);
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

  toggleAccount(sup: AdminSupplierItem): void {
    const action = sup.account_status === 'active' ? 'Suspend' : 'Restore';
    if (!window.confirm(`${action} account for ${sup.full_name}?`)) return;
    this.busyId.set(sup.id);
    this.feedback.set('');
    this.error.set('');
    this.api.toggleAccountStatus(sup.id).subscribe({
      next: res => {
        this.busyId.set('');
        this.feedback.set(res.message || 'Account updated.');
        this.loadSuppliers();
      },
      error: err => {
        this.busyId.set('');
        this.error.set(err.error?.message || 'Unable to update account.');
      }
    });
  }
}
