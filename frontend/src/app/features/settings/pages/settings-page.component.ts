import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../auth/services/auth.service';
import { Supplier } from '../../auth/models/supplier.model';
import { CustomerPricePreview, PriceHikeHistoryItem, SettingsService } from '../services/settings.service';

interface GroupedPricePreview {
  milk_type: string;
  current_price: number;
  new_price: number;
  count: number;
}

@Component({
  selector: 'app-settings-page',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterLink],
  template: `
    <div class="page-header" *ngIf="!activeTab">
      <div>
        <h1>Settings</h1>
        <p>Choose a section to manage your account and preferences.</p>
      </div>
    </div>

    <div class="sub-header" *ngIf="activeTab">
      <button type="button" class="back-btn" (click)="activeTab = null">← Back to Settings</button>
    </div>

    <div class="loading" *ngIf="loading">Loading settings…</div>

    <div class="menu-list" *ngIf="!loading && !activeTab">
      <button type="button" class="menu-item" (click)="activeTab = 'price'">
        <div class="menu-icon price">₹</div>
        <div class="menu-copy">
          <strong>Price Change</strong>
          <span>Update milk rate per litre &amp; view recent changes</span>
        </div>
        <span class="chevron">›</span>
      </button>

      <button type="button" class="menu-item" (click)="activeTab = 'profile'">
        <div class="menu-icon profile">👤</div>
        <div class="menu-copy">
          <strong>Supplier Profile</strong>
          <span>{{supplier?.business_name || supplier?.full_name || 'Edit name, mobile, email & location'}}</span>
        </div>
        <span class="chevron">›</span>
      </button>

      <button type="button" class="menu-item" *ngIf="supplier && !supplier.is_admin" (click)="activeTab = 'plan'">
        <div class="menu-icon plan">★</div>
        <div class="menu-copy">
          <strong>Subscription &amp; Plan</strong>
          <span>{{(supplier.subscription_status || 'active') | titlecase}} · {{supplier.remaining_days ?? 0}} day(s) remaining</span>
        </div>
        <span class="chevron">›</span>
      </button>

      <button type="button" class="menu-item" (click)="activeTab = 'help'">
        <div class="menu-icon help">?</div>
        <div class="menu-copy">
          <strong>Help &amp; Support</strong>
          <span>Contact Ujjwal Singh · ujjwalsingh7299&#64;gmail.com</span>
        </div>
        <span class="chevron">›</span>
      </button>

      <button type="button" class="menu-item logout-item" (click)="logout()">
        <div class="menu-icon logout">⎋</div>
        <div class="menu-copy">
          <strong>Logout</strong>
          <span>Sign out of your PureDairy account</span>
        </div>
        <span class="chevron">›</span>
      </button>
    </div>

    <div class="tab-content" *ngIf="!loading && activeTab">
      <div class="layout" *ngIf="activeTab === 'price'">
        <section class="card hike-card">
        <div class="card-head">
          <div>
            <h2>Milk price adjustment</h2>
            <p>Increase or decrease the per-litre milk price across all or selected customers (e.g. 5 or -5).</p>
          </div>
        </div>

        <form [formGroup]="form" (ngSubmit)="applyHike()">
          <div class="form-grid">
            <label>
              Price change (₹ per litre)
              <input type="number" min="-1000" max="1000" step="0.5" formControlName="amount" placeholder="e.g. 5 or -5">
            </label>
            <label>
              Apply to customers
              <select formControlName="status">
                <option value="all">All customers ({{totalCustomers}})</option>
                <option value="active">Active customers only ({{activeCustomers}})</option>
              </select>
            </label>
            <label>
              Milk type
              <select formControlName="milk_type">
                <option value="">All milk types</option>
                <option *ngFor="let type of milkTypes" [value]="type">{{type}}</option>
              </select>
            </label>
          </div>

          <div class="preview-box" *ngIf="matchingCustomers.length > 0">
            <div class="preview-summary">
              <span>
                <strong>{{matchingCustomers.length}} customer(s)</strong> will be updated
                <ng-container *ngIf="adjustmentAmount !== 0">by <strong>{{formatDelta(adjustmentAmount)}}</strong></ng-container>
              </span>
              <button type="button" class="link-btn" (click)="toggleCustomerList()">
                {{showCustomers ? 'Hide customer list' : 'View customers (' + matchingCustomers.length + ')'}}
              </button>
            </div>

            <div class="preview-list" *ngIf="!showCustomers">
              <div class="preview-row preview-head">
                <strong>Milk type</strong>
                <strong>Customers</strong>
                <strong>Current price</strong>
                <strong>New price</strong>
              </div>
              <div class="preview-row" *ngFor="let group of groupedPreview">
                <span>{{group.milk_type}}</span>
                <span>{{group.count}}</span>
                <span>₹{{group.current_price | number:'1.2-2'}}/L</span>
                <strong [class.new-price]="group.new_price > 0" [class.invalid-price]="group.new_price <= 0">
                  ₹{{group.new_price | number:'1.2-2'}}/L
                </strong>
              </div>
            </div>

            <div class="customer-expand" *ngIf="showCustomers">
              <div class="preview-search">
                <input
                  type="search"
                  [(ngModel)]="previewSearch"
                  [ngModelOptions]="{standalone: true}"
                  placeholder="Filter preview by customer name"
                >
              </div>
              <div class="preview-list">
                <div class="preview-row preview-head">
                  <strong>Customer</strong>
                  <strong>Milk</strong>
                  <strong>Current price</strong>
                  <strong>New price</strong>
                </div>
                <div class="preview-row" *ngFor="let customer of filteredExpandedCustomers">
                  <span>{{customer.name}}</span>
                  <span>{{customer.milk_type}}</span>
                  <span>₹{{customer.individual_milk_price | number:'1.2-2'}}/L</span>
                  <strong
                    [class.new-price]="newCustomerPrice(customer) > 0"
                    [class.invalid-price]="newCustomerPrice(customer) <= 0"
                  >
                    ₹{{newCustomerPrice(customer) | number:'1.2-2'}}/L
                  </strong>
                </div>
              </div>
            </div>
          </div>

          <p class="empty-inline" *ngIf="matchingCustomers.length === 0">No customers match this filter.</p>
          <p class="error" *ngIf="hasInvalidNewPrice">New price must stay above ₹0.00/L for all matching customers.</p>
          <p class="feedback" *ngIf="feedback">{{feedback}}</p>
          <p class="error" *ngIf="error">{{error}}</p>

          <div class="actions">
            <button
              class="primary"
              type="submit"
              [disabled]="form.invalid || adjustmentAmount === 0 || hasInvalidNewPrice || matchingCustomers.length === 0 || saving"
            >
              {{saving ? 'Updating prices…' : (adjustmentAmount < 0 ? 'Apply price decrease' : 'Apply price update')}}
            </button>
          </div>
        </form>
      </section>

      <section class="card">
        <h2>Recent price changes</h2>
        <div class="empty-inline" *ngIf="priceHikes.length === 0">No price changes applied yet.</div>
        <div class="history-list" *ngIf="priceHikes.length > 0">
          <div class="history-row" *ngFor="let item of priceHikes">
            <div>
              <strong [class.invalid-price]="item.amount < 0">{{formatDelta(item.amount)}}</strong>
              <span>{{item.milk_type || 'All milk types'}} · {{item.status === 'active' ? 'Active only' : 'All customers'}}</span>
            </div>
            <div class="history-meta">
              <strong>{{item.updated_count}} customers</strong>
              <span>{{item.applied_at | date:'dd MMM yyyy, h:mm a'}}</span>
            </div>
          </div>
        </div>
      </section>
      </div>

      <section class="card single-card" *ngIf="activeTab === 'profile' && supplier">
        <div class="profile-header">
          <h2>Supplier profile</h2>
          <button type="button" class="secondary-btn" *ngIf="!editingProfile" (click)="startEditProfile()">Edit</button>
        </div>

        <div class="profile-list" *ngIf="!editingProfile">
          <div><span>Full name</span><strong>{{supplier.full_name}}</strong></div>
          <div><span>Business name</span><strong>{{supplier.business_name || '—'}}</strong></div>
          <div><span>Mobile</span><strong>{{supplier.mobile_number}}</strong></div>
          <div><span>Email</span><strong>{{supplier.email}}</strong></div>
          <div><span>Location</span><strong>{{locationText || '—'}}</strong></div>
        </div>

        <form class="profile-form" *ngIf="editingProfile" [formGroup]="profileForm" (ngSubmit)="saveProfile()">
          <label>Full name<input formControlName="full_name" placeholder="Full name"></label>
          <label>Business name<input formControlName="business_name" placeholder="Business name"></label>
          <label>Mobile number<input formControlName="mobile_number" placeholder="9876543210"></label>
          <label>Email<input type="email" formControlName="email" placeholder="you@business.com"></label>
          <label>Address<input formControlName="address" placeholder="Street / area"></label>
          <div class="two-col">
            <label>City<input formControlName="city" placeholder="City"></label>
            <label>State<input formControlName="state" placeholder="State"></label>
          </div>
          <p class="error" *ngIf="profileError">{{profileError}}</p>
          <div class="profile-actions">
            <button type="button" class="secondary-btn" (click)="cancelEditProfile()">Cancel</button>
            <button class="primary" type="submit" [disabled]="profileForm.invalid || savingProfile">
              {{savingProfile ? 'Saving…' : 'Save profile'}}
            </button>
          </div>
        </form>

        <p class="feedback" *ngIf="profileFeedback">{{profileFeedback}}</p>
      </section>

      <section class="card single-card plan-card" *ngIf="activeTab === 'plan' && supplier && !supplier.is_admin">
        <div class="profile-header">
          <h2>Subscription &amp; Plan</h2>
          <a class="secondary-btn extend-link" [routerLink]="['/recharge']" [queryParams]="{email: supplier.email}">
            Extend / Renew
          </a>
        </div>
        <div class="profile-list">
          <div><span>Status</span><strong class="plan-active">{{(supplier.subscription_status || 'active') | titlecase}}</strong></div>
          <div><span>Remaining days</span><strong>{{supplier.remaining_days ?? 0}} day(s)</strong></div>
          <div *ngIf="supplier.subscription_expires_at">
            <span>Valid until</span>
            <strong>{{supplier.subscription_expires_at | date:'dd MMM yyyy, h:mm a'}}</strong>
          </div>
        </div>
      </section>

      <section class="card single-card help-card" *ngIf="activeTab === 'help'">
        <h2>Help &amp; Support</h2>
        <p class="help-text">Need help, found an issue, or have a feature request? Reach out anytime.</p>
        <div class="profile-list">
          <div><span>Developer</span><strong>Ujjwal Singh</strong></div>
          <div>
            <span>Support email</span>
            <a class="help-link" href="mailto:ujjwalsingh7299@gmail.com">ujjwalsingh7299@gmail.com</a>
          </div>
        </div>
      </section>
    </div>
  `,
  styles: [
    `.page-header h1{margin:0;letter-spacing:-0.015em}.page-header p{color:var(--muted);margin:6px 0 0}`,
    `.sub-header{margin-bottom:14px}`,
    `.back-btn{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--border-strong);background:var(--surface);color:var(--brand);border-radius:10px;padding:9px 14px;font-weight:700;font-size:14px;cursor:pointer;min-height:42px}`,
    `.back-btn:hover{background:var(--brand-soft)}`,
    `.menu-list{display:grid;gap:12px;margin-top:20px;max-width:680px}`,
    `.menu-item{width:100%;display:flex;align-items:center;gap:14px;padding:16px 18px;border:1px solid var(--border);border-radius:var(--radius);background:var(--surface);color:var(--text);text-align:left;cursor:pointer;box-shadow:var(--shadow-sm)}`,
    `.menu-item:hover{background:var(--surface-muted);border-color:var(--border-strong);transform:translateY(-1px)}`,
    `.menu-icon{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;font-weight:800;font-size:18px;flex:0 0 auto;background:var(--brand-soft);color:var(--brand)}`,
    `.menu-icon.plan{background:#fef3c7;color:#b45309}`,
    `.menu-icon.help{background:#e0f2fe;color:#0369a1}`,
    `.menu-icon.logout{background:var(--danger-soft);color:var(--danger)}`,
    `.logout-item strong{color:var(--danger)}`,
    `.menu-copy{display:grid;gap:3px;flex:1;min-width:0}`,
    `.menu-copy strong{font-size:16px}.menu-copy span{color:var(--muted);font-size:13px}`,
    `.chevron{font-size:22px;color:var(--muted);line-height:1}`,
    `.tab-content{margin-top:6px}`,
    `.single-card{max-width:640px}`,
    `.loading{padding:24px;color:var(--muted)}`,
    `.layout{display:grid;grid-template-columns:1.4fr 1fr;gap:16px;align-items:start}`,
    `.side-column{display:grid;gap:16px}`,
    `.card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:20px;box-shadow:var(--shadow-sm)}`,
    `.card h2{margin:0 0 6px}.card-head p{margin:0 0 16px;color:var(--muted)}`,
    `.form-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}`,
    `.form-grid label{display:grid;gap:6px;font-weight:650;font-size:13px}`,
    `.form-grid input,.form-grid select{height:44px;border:1px solid var(--border-strong);border-radius:10px;padding:0 10px;background:white}`,
    `.preview-box{margin-top:16px;border:1px solid var(--border);border-radius:12px;overflow:hidden}`,
    `.preview-summary{background:var(--brand-soft);color:var(--brand);padding:10px 12px;font-size:14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}`,
    `.link-btn{border:0;background:none;color:var(--brand);font-weight:700;cursor:pointer;padding:0;text-decoration:underline;font-size:13px}`,
    `.preview-search{padding:10px 12px;border-top:1px solid #edf2ef;background:var(--surface-muted)}`,
    `.preview-search input{width:100%;height:38px;border:1px solid var(--border-strong);border-radius:8px;padding:0 10px;background:white}`,
    `.preview-list{max-height:240px;overflow-y:auto}`,
    `.preview-row{display:grid;grid-template-columns:1.3fr 0.8fr 1fr 1fr;gap:10px;padding:10px 12px;border-top:1px solid #edf2ef;align-items:center}`,
    `.preview-head{background:var(--surface-muted);color:var(--muted);font-size:13px}`,
    `.new-price{color:var(--brand)}.invalid-price{color:var(--danger)}`,
    `.actions{margin-top:16px;display:flex;justify-content:flex-end}`,
    `.primary{border:0;border-radius:10px;background:var(--brand);color:white;padding:11px 16px;font-weight:700;cursor:pointer}`,
    `.primary:hover:not(:disabled){background:var(--brand-hover)}`,
    `button:disabled{opacity:.55;cursor:not-allowed}`,
    `.feedback{color:var(--brand);background:var(--brand-soft);padding:10px 12px;border-radius:10px;margin:14px 0 0}`,
    `.error{color:var(--danger);background:var(--danger-soft);padding:10px 12px;border-radius:10px;margin:14px 0 0}`,
    `.empty-inline{color:#748078;padding:12px 0;margin:0}`,
    `.profile-header{display:flex;justify-content:space-between;align-items:center;gap:10px}`,
    `.secondary-btn{border:1px solid #d6e1db;background:white;color:#1d7554;border-radius:8px;padding:7px 12px;font-weight:700;cursor:pointer;font-size:13px}`,
    `.profile-list{display:grid;gap:10px;margin-top:12px}`,
    `.profile-list div{display:flex;justify-content:space-between;gap:12px;padding-bottom:8px;border-bottom:1px solid #edf1ef}`,
    `.profile-list div:last-child{border-bottom:0;padding-bottom:0}.profile-list span{color:#66736d}`,
    `.profile-form{display:grid;gap:10px;margin-top:12px}`,
    `.profile-form label{display:grid;gap:5px;font-weight:650;font-size:13px}`,
    `.profile-form input{height:38px;border:1px solid #d7e0db;border-radius:8px;padding:0 10px;background:white}`,
    `.two-col{display:grid;grid-template-columns:1fr 1fr;gap:10px}`,
    `.profile-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:6px}`,
    `.history-list{display:grid;gap:10px;margin-top:12px}`,
    `.history-row{display:flex;justify-content:space-between;align-items:center;gap:10px;padding-bottom:10px;border-bottom:1px solid #edf1ef}`,
    `.history-row:last-child{border-bottom:0;padding-bottom:0}`,
    `.history-row div{display:grid;gap:3px}.history-row span{color:#748078;font-size:12px}.history-meta{text-align:right}`,
    `.help-text{margin:0 0 12px;color:var(--muted);font-size:14px}`,
    `.help-link{color:var(--brand);font-weight:700;text-decoration:none;word-break:break-all}`,
    `.help-link:hover{text-decoration:underline}`,
    `.extend-link{text-decoration:none;display:inline-flex;align-items:center}`,
    `.plan-active{color:var(--brand)}`,
    `@media(max-width:980px){.layout{grid-template-columns:1fr}.form-grid{grid-template-columns:1fr}}`,
    `@media(max-width:600px){.page-header h1{font-size:24px}.menu-item{padding:14px}.menu-icon{width:40px;height:40px}.card{padding:14px}.form-grid input,.form-grid select,.profile-form input{height:44px}.actions .primary{width:100%;min-height:44px}.two-col{grid-template-columns:1fr}.profile-actions{flex-direction:column-reverse}.profile-actions button{width:100%;min-height:44px}.preview-row{grid-template-columns:1fr 1fr}}`
  ]
})
export class SettingsPageComponent implements OnInit {
  private api = inject(SettingsService);
  private auth = inject(AuthService);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private cdr = inject(ChangeDetectorRef);

  supplier: Supplier | null = null;
  totalCustomers = 0;
  activeCustomers = 0;
  milkTypes: string[] = [];
  previews: CustomerPricePreview[] = [];
  priceHikes: PriceHikeHistoryItem[] = [];

  showCustomers = false;
  previewSearch = '';
  activeTab: 'price' | 'profile' | 'plan' | 'help' | null = null;
  loading = true;
  saving = false;
  feedback = '';
  error = '';

  editingProfile = false;
  savingProfile = false;
  profileFeedback = '';
  profileError = '';

  form = this.fb.nonNullable.group({
    amount: [5, [Validators.required, Validators.min(-1000), Validators.max(1000)]],
    status: ['all' as 'all' | 'active'],
    milk_type: ''
  });

  profileForm = this.fb.nonNullable.group({
    full_name: ['', Validators.required],
    business_name: '',
    mobile_number: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    address: '',
    city: '',
    state: ''
  });

  ngOnInit(): void {
    this.load();
  }

  get adjustmentAmount(): number {
    return Number((Number(this.form.getRawValue().amount || 0)).toFixed(2));
  }

  get matchingCustomers(): CustomerPricePreview[] {
    const { status, milk_type } = this.form.getRawValue();
    return this.previews.filter(c =>
      (status === 'all' || c.status === 'active') &&
      (!milk_type || c.milk_type === milk_type)
    );
  }

  get hasInvalidNewPrice(): boolean {
    if (this.adjustmentAmount >= 0) return false;
    return this.matchingCustomers.some(c => this.newCustomerPrice(c) <= 0);
  }

  get groupedPreview(): GroupedPricePreview[] {
    const delta = this.adjustmentAmount;
    const groups = new Map<string, GroupedPricePreview>();
    for (const customer of this.matchingCustomers) {
      const key = `${customer.milk_type}__${customer.individual_milk_price.toFixed(2)}`;
      const existing = groups.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        groups.set(key, {
          milk_type: customer.milk_type || 'Standard',
          current_price: customer.individual_milk_price,
          new_price: Number((customer.individual_milk_price + delta).toFixed(2)),
          count: 1
        });
      }
    }
    return Array.from(groups.values()).sort((a, b) =>
      a.milk_type.localeCompare(b.milk_type) || a.current_price - b.current_price
    );
  }

  get filteredExpandedCustomers(): CustomerPricePreview[] {
    const term = this.previewSearch.trim().toLowerCase();
    const list = term
      ? this.matchingCustomers.filter(c => c.name.toLowerCase().includes(term))
      : this.matchingCustomers;
    return list.slice(0, 100);
  }

  get locationText(): string {
    if (!this.supplier) return '';
    return [this.supplier.address, this.supplier.city, this.supplier.state].filter(Boolean).join(', ');
  }

  newCustomerPrice(customer: CustomerPricePreview): number {
    return Number((customer.individual_milk_price + this.adjustmentAmount).toFixed(2));
  }

  formatDelta(amount: number): string {
    const sign = amount >= 0 ? '+' : '-';
    return `${sign}₹${Math.abs(amount).toFixed(2)}/L`;
  }

  toggleCustomerList(): void {
    this.showCustomers = !this.showCustomers;
    if (!this.showCustomers) {
      this.previewSearch = '';
    }
  }

  logout(): void {
    this.auth.logout().subscribe({
      next: () => this.router.navigate(['/login']),
      error: () => {
        localStorage.removeItem('supplier');
        this.router.navigate(['/login']);
      }
    });
  }

  startEditProfile(): void {
    if (!this.supplier) return;
    this.profileFeedback = '';
    this.profileError = '';
    this.profileForm.reset({
      full_name: this.supplier.full_name || '',
      business_name: this.supplier.business_name || '',
      mobile_number: this.supplier.mobile_number || '',
      email: this.supplier.email || '',
      address: this.supplier.address || '',
      city: this.supplier.city || '',
      state: this.supplier.state || ''
    });
    this.editingProfile = true;
  }

  cancelEditProfile(): void {
    this.editingProfile = false;
    this.savingProfile = false;
    this.profileError = '';
  }

  saveProfile(): void {
    if (this.profileForm.invalid || this.savingProfile) return;
    this.savingProfile = true;
    this.profileError = '';
    this.profileFeedback = '';
    this.api.updateProfile(this.profileForm.getRawValue()).subscribe({
      next: result => {
        const updated = result.data?.supplier;
        if (updated) {
          this.supplier = updated;
          this.auth.storeSupplier(updated);
        }
        this.editingProfile = false;
        this.savingProfile = false;
        this.profileFeedback = result.message || 'Supplier profile updated successfully.';
        this.cdr.markForCheck();
      },
      error: err => {
        this.profileError =
          err.error?.errors?.email ||
          err.error?.errors?.mobile_number ||
          err.error?.message ||
          'Unable to update supplier profile.';
        this.savingProfile = false;
        this.cdr.markForCheck();
      }
    });
  }

  load(): void {
    const cached = this.api.getCached();
    if (cached) {
      this.supplier = cached.supplier;
      this.totalCustomers = cached.total_customers;
      this.activeCustomers = cached.active_customers;
      this.milkTypes = cached.milk_types;
      this.previews = cached.customer_previews;
      this.priceHikes = cached.price_hikes;
      this.loading = false;
    } else {
      this.supplier = this.auth.getSupplier();
      this.loading = true;
    }
    this.error = '';
    this.api.get().subscribe({
      next: result => {
        const data = result.data;
        this.supplier = data?.supplier || this.supplier;
        this.totalCustomers = data?.total_customers || 0;
        this.activeCustomers = data?.active_customers || 0;
        this.milkTypes = data?.milk_types || [];
        this.previews = data?.customer_previews || [];
        this.priceHikes = data?.price_hikes || [];
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: err => {
        if (!cached) {
          this.error = err.error?.message || 'Unable to load settings.';
        }
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  applyHike(): void {
    if (
      this.form.invalid ||
      this.adjustmentAmount === 0 ||
      this.hasInvalidNewPrice ||
      this.matchingCustomers.length === 0 ||
      this.saving
    ) {
      return;
    }

    const { status, milk_type } = this.form.getRawValue();
    const amount = this.adjustmentAmount;
    const count = this.matchingCustomers.length;
    const actionWord = amount > 0 ? 'Increase' : 'Decrease';
    if (!window.confirm(`${actionWord} milk price by ₹${Math.abs(amount).toFixed(2)}/L for ${count} customer(s)?`)) {
      return;
    }

    this.saving = true;
    this.feedback = '';
    this.error = '';
    this.api.applyPriceHike({
      amount,
      status,
      milk_type
    }).subscribe({
      next: result => {
        const data = result.data;
        this.totalCustomers = data?.total_customers || 0;
        this.activeCustomers = data?.active_customers || 0;
        this.milkTypes = data?.milk_types || [];
        this.previews = data?.customer_previews || [];
        this.priceHikes = data?.price_hikes || [];
        this.feedback = result.message || `Milk price updated by ${this.formatDelta(amount)}.`;
        this.saving = false;
        this.cdr.markForCheck();
      },
      error: err => {
        this.error = err.error?.errors?.amount || err.error?.message || 'Unable to update milk price.';
        this.saving = false;
        this.cdr.markForCheck();
      }
    });
  }
}
