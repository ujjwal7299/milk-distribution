import { Component, inject, signal } from '@angular/core';
import { NgIf } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, NgIf],
  template: `<div class="form-card">
    <h2>Welcome back</h2>
    <p class="subtitle">Sign in to your PureDairy account</p>
    <p class="info" *ngIf="resetSuccess()">Password updated! Sign in with your new password.</p>
    <form [formGroup]="form" (ngSubmit)="submit()">
      <label>Email
        <input type="email" formControlName="email" autocomplete="email" placeholder="you@business.com">
      </label>
      <label>Password
        <div class="password-wrap">
          <input [type]="showPassword() ? 'text' : 'password'" formControlName="password" autocomplete="current-password" placeholder="Enter your password">
          <button type="button" class="toggle-pw" (click)="showPassword.set(!showPassword())" [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'">
            {{showPassword() ? 'Hide' : 'Show'}}
          </button>
        </div>
      </label>
      <div class="forgot-row"><a routerLink="/forgot-password">Forgot password?</a></div>
      <p class="error" *ngIf="error()">{{error()}}</p>
      <button type="submit" class="submit-btn" [disabled]="loading()">{{loading() ? 'Signing in…' : 'Sign in'}}</button>
    </form>
    <p class="switch">New supplier? <a routerLink="/register">Create an account</a> · <a routerLink="/recharge">Recharge Plan</a></p>
  </div>`,
  styles:[`.form-card{width:min(440px,100%);background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:28px;box-shadow:var(--shadow-sm)}h2{font-size:26px;margin:0;letter-spacing:-0.015em}.subtitle{color:var(--muted);margin:6px 0 22px;font-size:14px}form{display:grid;gap:16px}label{display:grid;gap:7px;font-weight:600;font-size:14px;color:var(--text)}input{width:100%;height:48px;border:1px solid var(--border-strong);border-radius:10px;padding:0 13px;font-size:16px;background:var(--surface-muted);color:var(--text)}.password-wrap{position:relative;display:flex;align-items:center}.password-wrap input{padding-right:64px}.toggle-pw{position:absolute;right:8px;border:0;background:transparent;color:var(--brand);font-size:13px;font-weight:700;padding:6px 8px;cursor:pointer}.forgot-row{display:flex;justify-content:flex-end;margin-top:-6px}.forgot-row a{color:var(--brand);font-size:13px;font-weight:650;text-decoration:none}.submit-btn{height:48px;border:0;border-radius:10px;background:var(--brand);color:white;font-weight:700;font-size:15px;cursor:pointer}.submit-btn:hover:not(:disabled){background:var(--brand-hover)}.submit-btn:disabled{opacity:.6;cursor:wait}.info{color:var(--brand);background:var(--brand-soft);padding:10px 12px;border-radius:10px;margin:0 0 14px;font-size:14px}.error{color:var(--danger);background:var(--danger-soft);padding:10px 12px;border-radius:10px;margin:0;font-size:14px}.switch{text-align:center;color:var(--muted);margin:18px 0 0;font-size:14px}.switch a{color:var(--brand);font-weight:700;text-decoration:none}@media(max-width:600px){.form-card{padding:22px 18px}h2{font-size:23px}}`]
})
export class LoginPageComponent {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  loading = signal(false);
  showPassword = signal(false);
  error = signal('');
  resetSuccess = signal(this.route.snapshot.queryParamMap.get('reset') === '1');
  form = this.fb.nonNullable.group({ email: ['', [Validators.required, Validators.email]], password: ['', Validators.required] });

  submit(): void {
    if (this.form.invalid) {
      this.error.set('Please enter a valid email and password.');
      return;
    }
    this.loading.set(true); this.error.set('');
    this.auth.login(this.form.getRawValue()).subscribe({
      next: res => this.router.navigate([res.data?.is_admin ? '/admin' : '/dashboard']),
      error: err => {
        this.loading.set(false);
        if (err.status === 403 && err.error?.errors?.code === 'SUBSCRIPTION_REQUIRED') {
          this.router.navigate(['/recharge'], {
            queryParams: { email: err.error?.errors?.email || this.form.controls.email.value }
          });
          return;
        }
        this.error.set(err.error?.message || 'Unable to sign in');
      },
      complete: () => this.loading.set(false)
    });
  }
}
