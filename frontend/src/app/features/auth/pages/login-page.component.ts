import { Component, inject, signal } from '@angular/core';
import { NgIf } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, NgIf],
  template: `<div class="form-card"><h2>Welcome back</h2><p class="subtitle">Sign in to manage your dairy business</p><form [formGroup]="form" (ngSubmit)="submit()"><label>Email<input type="email" formControlName="email" placeholder="you@business.com"></label><label>Password<input type="password" formControlName="password" placeholder="Your password"></label><p class="error" *ngIf="error()">{{error()}}</p><button [disabled]="form.invalid || loading()">{{loading() ? 'Signing in…' : 'Sign in'}}</button></form><p class="switch">New supplier? <a routerLink="/register">Create an account</a></p></div>`,
  styles:[`.form-card{width:min(440px,100%);background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:28px;box-shadow:var(--shadow-sm)}h2{font-size:28px;margin:0;letter-spacing:-0.01em}.subtitle{color:var(--muted);margin:6px 0 22px}form{display:grid;gap:16px}label{display:grid;gap:7px;font-weight:600;font-size:14px;color:var(--text)}input{height:48px;border:1px solid var(--border-strong);border-radius:10px;padding:0 13px;font-size:16px;background:white}button{height:48px;border:0;border-radius:10px;background:var(--brand);color:white;font-weight:700;cursor:pointer}button:hover:not(:disabled){background:var(--brand-hover)}button:disabled{opacity:.55}.error{color:var(--danger);background:var(--danger-soft);padding:10px 12px;border-radius:10px;margin:0;font-size:14px}.switch{text-align:center;color:var(--muted);margin:18px 0 0;font-size:14px}.switch a{color:var(--brand);font-weight:700;text-decoration:none}@media(max-width:600px){.form-card{padding:22px 18px}h2{font-size:24px}}`]
})
export class LoginPageComponent {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);
  loading = signal(false);
  error = signal('');
  form = this.fb.nonNullable.group({ email: ['', [Validators.required, Validators.email]], password: ['', Validators.required] });

  submit(): void {
    if (this.form.invalid) return;
    this.loading.set(true); this.error.set('');
    this.auth.login(this.form.getRawValue()).subscribe({
      next: () => this.router.navigate(['/dashboard']),
      error: err => { this.error.set(err.error?.message || 'Unable to sign in'); this.loading.set(false); },
      complete: () => this.loading.set(false)
    });
  }
}
