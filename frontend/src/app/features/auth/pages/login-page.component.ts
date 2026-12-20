import { Component, inject, signal } from '@angular/core';
import { NgIf } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, NgIf],
  template: `<div class="form-card"><h2>Welcome back</h2><p class="subtitle">Sign in to manage your dairy business</p><form [formGroup]="form" (ngSubmit)="submit()"><label>Email<input type="email" formControlName="email" placeholder="you@business.com"></label><label>Password<input type="password" formControlName="password" placeholder="Your password"></label><p class="error" *ngIf="error()">{{error()}}</p><button [disabled]="form.invalid || loading()">{{loading() ? 'Signing in…' : 'Sign in'}}</button></form><p class="switch">New supplier? <a routerLink="/register">Create an account</a></p></div>`,
  styles:[`.form-card{width:min(420px,100%)}h2{font-size:32px;margin:0}.subtitle{color:#66736d;margin:8px 0 24px}form{display:grid;gap:16px}label{display:grid;gap:8px;font-weight:650;color:#31443c}input{height:48px;border:1px solid #d7e0db;border-radius:9px;padding:0 12px;font-size:16px;background:white}input:focus{outline:2px solid #a7d6bf;border-color:#35a675}button{height:48px;border:0;border-radius:9px;background:#1d7554;color:white;font-weight:700;cursor:pointer}button:disabled{opacity:.55}.error{color:#a83a3a;background:#fff1f1;padding:10px;border-radius:8px;margin:0}.switch{text-align:center;color:#66736d;margin-top:18px}.switch a{color:#1d7554;font-weight:700}@media(max-width:600px){h2{font-size:26px}.subtitle{margin-bottom:20px}}`]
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
