import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import QRCode from 'qrcode';
import { AuthService } from '../../auth/services/auth.service';
import { SubscriptionService, SubscriptionStatusResponse } from '../services/subscription.service';

@Component({
  selector: 'app-recharge-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="form-card">
      <h2>{{details()?.subscription_status === 'active' ? 'Extend PureDairy Plan' : 'Activate PureDairy'}}</h2>
      <p class="subtitle">Choose duration, pay via UPI, and submit your UTR number.</p>

      <div class="email-lookup" *ngIf="!details() && !loading()">
        <label>Registered email
          <input type="email" [(ngModel)]="email" placeholder="you@business.com">
        </label>
        <button type="button" class="primary" (click)="loadStatus()" [disabled]="!email.trim()">Load Plan</button>
      </div>

      <p class="loading" *ngIf="loading()">Loading plan details…</p>
      <p class="error" *ngIf="error()">{{error()}}</p>

      <ng-container *ngIf="details() as info">
        <div class="plan-banner">
          <div>
            <strong>₹{{info.selected_amount}} · +{{info.selected_days}} days</strong>
            <span>
              {{info.full_name || info.email}} · {{info.selected_months}} month(s)
              <ng-container *ngIf="info.subscription_status === 'active'">
                · Total after approval: <strong>{{info.remaining_days + info.selected_days}} days</strong>
              </ng-container>
            </span>
          </div>
          <span class="status-pill" [class]="info.subscription_status">
            {{info.subscription_status | titlecase}}
          </span>
        </div>

        <div class="status-box approved" *ngIf="info.subscription_status === 'active'">
          <strong>Current plan active · {{info.remaining_days}} day(s) remaining</strong>
          <p *ngIf="info.subscription_expires_at">Valid until {{info.subscription_expires_at | date:'dd MMM yyyy, h:mm a'}}</p>
        </div>

        <div class="status-box pending" *ngIf="info.latest_request?.status === 'pending'">
          <strong>Payment submitted — waiting for admin approval</strong>
          <p>
            UTR: <code>{{info.latest_request?.utr_number}}</code> ·
            ₹{{info.latest_request?.amount}} ({{info.latest_request?.months || 1}} mo / {{info.latest_request?.plan_days || info.plan_days}} days)
          </p>
          <button type="button" class="secondary" (click)="loadStatus()">Refresh status</button>
        </div>

        <div class="status-box rejected" *ngIf="info.latest_request?.status === 'rejected' && info.subscription_status !== 'active'">
          <strong>Previous UTR was rejected</strong>
          <p>{{info.latest_request?.admin_note || 'Please verify your UTR and submit again.'}}</p>
        </div>

        <ng-container *ngIf="info.latest_request?.status !== 'pending'">
          <div class="duration-box">
            <span class="duration-label">Select duration ({{info.plan_days}} days / month)</span>
            <div class="duration-pills">
              <button
                type="button"
                *ngFor="let m of monthOptions"
                class="dur-pill"
                [class.active]="selectedMonths === m"
                (click)="selectMonths(m)"
              >
                {{m}} mo · ₹{{m * info.plan_amount}}
              </button>
            </div>
          </div>

          <div class="qr-section" *ngIf="info.upi_id; else noUpi">
            <img *ngIf="qrDataUrl()" [src]="qrDataUrl()" alt="UPI QR code for ₹{{info.selected_amount}}" class="qr-img">
            <div class="upi-meta">
              <p>Scan with <strong>GPay, PhonePe, Paytm</strong> or any UPI app (₹{{info.selected_amount}} pre-filled)</p>
              <div class="upi-id-row">
                <code>{{info.upi_id}}</code>
                <button type="button" class="copy-btn" (click)="copyUpi(info.upi_id)">{{copied() ? 'Copied' : 'Copy UPI ID'}}</button>
              </div>
              <a *ngIf="info.upi_uri" [href]="info.upi_uri" class="upi-app-btn">Pay ₹{{info.selected_amount}} via UPI App</a>
            </div>
          </div>

          <ng-template #noUpi>
            <p class="error">UPI ID is not configured yet. Please contact support at ujjwalsingh7299@gmail.com.</p>
          </ng-template>

          <form class="utr-form" (ngSubmit)="submitUtr()">
            <label>Enter 12-digit UTR / UPI Reference Number
              <input [(ngModel)]="utrNumber" name="utr" placeholder="e.g. 435612345678" minlength="8" maxlength="32" required>
            </label>
            <p class="success" *ngIf="successMsg()">{{successMsg()}}</p>
            <button type="submit" class="primary" [disabled]="submitting() || !utrNumber.trim()">
              {{submitting() ? 'Submitting…' : 'Submit ₹' + info.selected_amount + ' UTR for Approval'}}
            </button>
          </form>
        </ng-container>
      </ng-container>

      <p class="switch">
        <a *ngIf="auth.isAuthenticated(); else loginBack" routerLink="/settings">Back to Settings</a>
        <ng-template #loginBack><a routerLink="/login">Back to Sign in</a></ng-template>
      </p>
    </div>
  `,
  styles: [`
    .form-card{width:min(520px,100%);background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:26px;box-shadow:var(--shadow-sm)}
    h2{margin:0;font-size:26px}.subtitle{margin:6px 0 18px;color:var(--muted);font-size:14px}
    .email-lookup{display:grid;gap:12px}
    label{display:grid;gap:6px;font-weight:600;font-size:14px;color:var(--text)}
    input{width:100%;height:46px;border:1px solid var(--border-strong);border-radius:10px;padding:0 12px;font-size:16px;background:var(--surface-muted);color:var(--text)}
    .plan-banner{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 14px;border:1px solid var(--border);border-radius:12px;background:var(--surface-muted);margin-bottom:14px}
    .plan-banner div{display:grid;gap:2px}.plan-banner strong{font-size:17px}.plan-banner span{font-size:13px;color:var(--muted)}
    .status-pill{padding:5px 10px;border-radius:999px;font-size:12px;font-weight:700;background:var(--brand-soft);color:var(--brand)}
    .status-pill.expired,.status-pill.pending{background:#fef3c7;color:#92400e}
    .duration-box{display:grid;gap:8px;margin-bottom:14px}
    .duration-label{font-size:13px;font-weight:650;color:var(--muted)}
    .duration-pills{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
    .dur-pill{border:1px solid var(--border-strong);background:var(--surface-muted);color:var(--text);border-radius:10px;padding:10px;font-weight:650;font-size:13px;cursor:pointer}
    .dur-pill.active{background:var(--brand);border-color:var(--brand);color:#fff}
    .qr-section{display:grid;justify-items:center;text-align:center;gap:12px;padding:16px;border:1px solid var(--border);border-radius:12px;background:var(--surface-muted);margin-bottom:16px}
    .qr-img{width:200px;height:200px;border-radius:12px;background:#fff;padding:8px;border:1px solid var(--border)}
    .upi-meta{display:grid;gap:10px;width:100%}
    .upi-meta p{margin:0;font-size:13px;color:var(--muted)}
    .upi-id-row{display:flex;justify-content:center;align-items:center;gap:8px;flex-wrap:wrap}
    code{background:var(--surface);border:1px solid var(--border);padding:4px 8px;border-radius:8px;font-size:13px}
    .copy-btn,.secondary{border:1px solid var(--border-strong);background:var(--surface);color:var(--brand);border-radius:8px;padding:6px 12px;font-weight:700;font-size:13px;cursor:pointer}
    .upi-app-btn,.primary-link{display:inline-flex;justify-content:center;align-items:center;height:44px;border-radius:10px;background:var(--brand-soft);color:var(--brand);font-weight:700;text-decoration:none;padding:0 14px}
    .primary-link{background:var(--brand);color:#fff;width:100%}
    .utr-form{display:grid;gap:12px}
    .primary{height:48px;border:0;border-radius:10px;background:var(--brand);color:#fff;font-weight:700;font-size:15px;cursor:pointer}
    .primary:hover:not(:disabled){background:var(--brand-hover)}.primary:disabled{opacity:.55;cursor:not-allowed}
    .status-box{padding:14px;border-radius:12px;margin-bottom:14px;display:grid;gap:6px}
    .status-box p{margin:0;font-size:13px}
    .status-box.approved{background:var(--brand-soft);color:var(--brand)}
    .status-box.pending{background:#fef3c7;color:#78350f}
    .status-box.rejected{background:var(--danger-soft);color:var(--danger)}
    .error{color:var(--danger);background:var(--danger-soft);padding:10px 12px;border-radius:10px;margin:10px 0 0;font-size:14px}
    .success{color:var(--brand);background:var(--brand-soft);padding:10px 12px;border-radius:10px;margin:0;font-size:14px}
    .loading{color:var(--muted)}
    .switch{text-align:center;margin:18px 0 0;font-size:14px}.switch a{color:var(--brand);font-weight:700;text-decoration:none}
    @media(max-width:600px){.form-card{padding:20px 16px}h2{font-size:23px}}
  `]
})
export class RechargePageComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private api = inject(SubscriptionService);
  readonly auth = inject(AuthService);

  readonly monthOptions = [1, 3, 6, 12];
  selectedMonths = 1;
  email = '';
  utrNumber = '';
  loading = signal(false);
  submitting = signal(false);
  copied = signal(false);
  error = signal('');
  successMsg = signal('');
  details = signal<SubscriptionStatusResponse | null>(null);
  qrDataUrl = signal('');

  ngOnInit(): void {
    const queryEmail = this.route.snapshot.queryParamMap.get('email') || this.auth.getSupplier()?.email || '';
    if (queryEmail) {
      this.email = queryEmail;
      this.loadStatus();
    }
  }

  selectMonths(months: number): void {
    this.selectedMonths = months;
    this.loadStatus();
  }

  loadStatus(): void {
    const target = this.email.trim();
    if (!target) return;
    this.loading.set(true);
    this.error.set('');
    this.api.getStatus(target, this.selectedMonths).subscribe({
      next: async res => {
        this.loading.set(false);
        this.details.set(res.data);
        if (res.data?.upi_uri) {
          try {
            this.qrDataUrl.set(await QRCode.toDataURL(res.data.upi_uri, { width: 220, margin: 1 }));
          } catch {
            this.qrDataUrl.set('');
          }
        }
      },
      error: err => {
        this.loading.set(false);
        this.error.set(err.error?.message || 'Unable to load subscription details.');
      }
    });
  }

  copyUpi(upiId: string): void {
    navigator.clipboard?.writeText(upiId);
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 1800);
  }

  submitUtr(): void {
    const utr = this.utrNumber.trim();
    if (!utr || !this.details()) return;
    this.submitting.set(true);
    this.error.set('');
    this.successMsg.set('');
    this.api.submitUtr(this.details()!.email, utr, this.selectedMonths).subscribe({
      next: res => {
        this.submitting.set(false);
        this.utrNumber = '';
        this.successMsg.set(res.message || 'UTR submitted for approval.');
        this.loadStatus();
      },
      error: err => {
        this.submitting.set(false);
        this.error.set(err.error?.message || 'Unable to submit UTR.');
      }
    });
  }
}
