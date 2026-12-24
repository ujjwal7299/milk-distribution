import { Component, inject, signal } from '@angular/core';
import { NgIf } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, NgIf],
  template: `<div class="form-card"><h2>Create supplier account</h2><p class="subtitle">Start managing your milk supply business</p><form [formGroup]="form" (ngSubmit)="submit()"><div class="grid"><label>Full name<input formControlName="full_name" placeholder="Ramesh Patel"></label><label>Business name <small>(optional)</small><input formControlName="business_name" placeholder="Patel Dairy"></label><label>Mobile number<input formControlName="mobile_number" placeholder="9876543210"></label><label>Email<input type="email" formControlName="email" placeholder="you@business.com"></label><label>Password<input type="password" formControlName="password" placeholder="Minimum 8 characters"></label><label>Address<input formControlName="address" placeholder="Street / area"></label><label>City<input formControlName="city" placeholder="City"></label><label>State<input formControlName="state" placeholder="State"></label></div><p class="error" *ngIf="error()">{{error()}}</p><button [disabled]="form.invalid || loading()">{{loading() ? 'Creating account…' : 'Create account'}}</button></form><p class="switch">Already registered? <a routerLink="/login">Sign in</a></p></div>`,
  styles:[`.form-card{width:min(720px,100%);background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:28px;box-shadow:var(--shadow-sm)}h2{font-size:28px;margin:0;letter-spacing:-0.01em}.subtitle{color:var(--muted);margin:6px 0 22px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}label{display:grid;gap:6px;font-weight:600;font-size:14px;color:var(--text)}small{display:inline;font-weight:400;color:var(--muted)}input{height:46px;border:1px solid var(--border-strong);border-radius:10px;padding:0 13px;font-size:16px;background:white}button{width:100%;height:48px;margin-top:18px;border:0;border-radius:10px;background:var(--brand);color:white;font-weight:700;cursor:pointer}button:hover:not(:disabled){background:var(--brand-hover)}button:disabled{opacity:.55}.error{color:var(--danger);background:var(--danger-soft);padding:10px 12px;border-radius:10px;margin:12px 0 0;font-size:14px}.switch{text-align:center;color:var(--muted);margin:18px 0 0;font-size:14px}.switch a{color:var(--brand);font-weight:700;text-decoration:none}@media(max-width:650px){.form-card{padding:20px 16px}h2{font-size:24px}.grid{grid-template-columns:1fr}}`]
})
export class RegisterPageComponent {
  private fb = inject(FormBuilder); private auth = inject(AuthService); private router = inject(Router);
  loading = signal(false); error = signal('');
  form = this.fb.nonNullable.group({
    full_name: ['', Validators.required], business_name: '', mobile_number: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]], password: ['', [Validators.required, Validators.minLength(8)]],
    address: '', city: '', state: ''
  });
  submit(): void {
    if (this.form.invalid) return;
    this.loading.set(true); this.error.set('');
    this.auth.register(this.form.getRawValue()).subscribe({
      next: () => this.router.navigate(['/dashboard']),
      error: err => { this.error.set(err.error?.message || 'Unable to create account'); this.loading.set(false); },
      complete: () => this.loading.set(false)
    });
  }
}
