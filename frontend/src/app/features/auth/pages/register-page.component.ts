import { Component, inject, signal } from '@angular/core';
import { NgIf } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, NgIf],
  template: `<div class="form-card">
    <h2>{{step() === 'details' ? 'Create supplier account' : 'Verify your email'}}</h2>
    <p class="subtitle" *ngIf="step() === 'details'">Start managing your milk supply business</p>
    <p class="subtitle" *ngIf="step() === 'otp'">Enter the 6-digit verification code sent to <strong>{{form.controls.email.value}}</strong></p>

    <form *ngIf="step() === 'details'" [formGroup]="form" (ngSubmit)="sendOtp()">
      <div class="grid">
        <label>Full name<input formControlName="full_name" placeholder="Ramesh Patel"></label>
        <label>Business name <small>(optional)</small><input formControlName="business_name" placeholder="Patel Dairy"></label>
        <label>Mobile number<input formControlName="mobile_number" placeholder="9876543210"></label>
        <label>Email<input type="email" formControlName="email" placeholder="you@business.com"></label>
        <label>Password<input type="password" formControlName="password" placeholder="Minimum 8 characters"></label>
        <label>Address<input formControlName="address" placeholder="Street / area"></label>
        <label>City<input formControlName="city" placeholder="City"></label>
        <label>State<input formControlName="state" placeholder="State"></label>
      </div>
      <p class="error" *ngIf="error()">{{error()}}</p>
      <button [disabled]="form.invalid || loading()">{{loading() ? 'Sending code…' : 'Send verification code'}}</button>
    </form>

    <form *ngIf="step() === 'otp'" [formGroup]="otpForm" (ngSubmit)="verifyAndCreate()">
      <p class="info" *ngIf="info()">{{info()}}</p>
      <label>6-digit verification code
        <input formControlName="otp" maxlength="6" inputmode="numeric" placeholder="123456">
      </label>
      <p class="error" *ngIf="error()">{{error()}}</p>
      <button [disabled]="otpForm.invalid || loading()">{{loading() ? 'Creating account…' : 'Verify & create account'}}</button>
      <div class="otp-actions">
        <button type="button" class="link-btn" [disabled]="loading()" (click)="resendOtp()">Resend code</button>
        <button type="button" class="link-btn" [disabled]="loading()" (click)="backToDetails()">Edit details</button>
      </div>
    </form>

    <p class="switch">Already registered? <a routerLink="/login">Sign in</a></p>
  </div>`,
  styles:[`.form-card{width:min(720px,100%);background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:28px;box-shadow:var(--shadow-sm)}h2{font-size:28px;margin:0;letter-spacing:-0.01em}.subtitle{color:var(--muted);margin:6px 0 22px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}label{display:grid;gap:6px;font-weight:600;font-size:14px;color:var(--text)}small{display:inline;font-weight:400;color:var(--muted)}input{height:46px;border:1px solid var(--border-strong);border-radius:10px;padding:0 13px;font-size:16px;background:white}button{width:100%;height:48px;margin-top:18px;border:0;border-radius:10px;background:var(--brand);color:white;font-weight:700;cursor:pointer}button:hover:not(:disabled){background:var(--brand-hover)}button:disabled{opacity:.55}.otp-actions{display:flex;justify-content:space-between;gap:12px;margin-top:12px}.link-btn{width:auto;height:auto;margin:0;background:transparent;color:var(--brand);padding:4px 2px;font-size:14px;font-weight:700}.link-btn:hover:not(:disabled){background:transparent;text-decoration:underline}.info{color:#155e3c;background:#e8f6ee;padding:10px 12px;border-radius:10px;margin:0 0 14px;font-size:14px}.error{color:var(--danger);background:var(--danger-soft);padding:10px 12px;border-radius:10px;margin:12px 0 0;font-size:14px}.switch{text-align:center;color:var(--muted);margin:18px 0 0;font-size:14px}.switch a{color:var(--brand);font-weight:700;text-decoration:none}@media(max-width:650px){.form-card{padding:20px 16px}h2{font-size:24px}.grid{grid-template-columns:1fr}}`]
})
export class RegisterPageComponent {
  private fb = inject(FormBuilder); private auth = inject(AuthService); private router = inject(Router);
  loading = signal(false); error = signal(''); info = signal(''); step = signal<'details' | 'otp'>('details');
  form = this.fb.nonNullable.group({
    full_name: ['', Validators.required], business_name: '', mobile_number: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]], password: ['', [Validators.required, Validators.minLength(8)]],
    address: '', city: '', state: ''
  });
  otpForm = this.fb.nonNullable.group({
    otp: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]]
  });

  sendOtp(): void {
    if (this.form.invalid) return;
    this.loading.set(true); this.error.set(''); this.info.set('');
    const { email, mobile_number, full_name } = this.form.getRawValue();
    this.auth.sendRegistrationOtp({ email, mobile_number, full_name }).subscribe({
      next: res => {
        this.loading.set(false);
        this.step.set('otp');
        this.info.set(res.message || 'Verification code sent to your email.');
      },
      error: err => {
        this.error.set(err.error?.message || 'Unable to send verification code');
        this.loading.set(false);
      }
    });
  }

  resendOtp(): void {
    this.sendOtp();
  }

  backToDetails(): void {
    this.error.set('');
    this.info.set('');
    this.otpForm.reset({ otp: '' });
    this.step.set('details');
  }

  verifyAndCreate(): void {
    if (this.form.invalid || this.otpForm.invalid) return;
    this.loading.set(true); this.error.set('');
    this.auth.register({ ...this.form.getRawValue(), otp: this.otpForm.controls.otp.value.trim() }).subscribe({
      next: res => {
        this.loading.set(false);
        if (res.data?.is_admin) {
          this.router.navigate(['/admin']);
        } else if (res.data?.subscription_status === 'trial' || res.data?.subscription_status === 'active') {
          this.router.navigate(['/dashboard']);
        } else {
          this.router.navigate(['/recharge'], { queryParams: { email: this.form.controls.email.value } });
        }
      },
      error: err => {
        this.error.set(err.error?.message || 'Unable to create account');
        this.loading.set(false);
      }
    });
  }
}
