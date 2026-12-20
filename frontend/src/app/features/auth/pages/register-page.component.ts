import { Component, inject, signal } from '@angular/core';
import { NgIf } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, NgIf],
  template: `<div class="form-card"><h2>Create supplier account</h2><p class="subtitle">Start managing your milk supply business</p><form [formGroup]="form" (ngSubmit)="submit()"><div class="grid"><label>Full name<input formControlName="full_name" placeholder="Ramesh Patel"></label><label>Business name <small>(optional)</small><input formControlName="business_name" placeholder="Patel Dairy"></label><label>Mobile number<input formControlName="mobile_number" placeholder="9876543210"></label><label>Email<input type="email" formControlName="email" placeholder="you@business.com"></label><label>Password<input type="password" formControlName="password" placeholder="Minimum 8 characters"></label><label>Address<input formControlName="address" placeholder="Street / area"></label><label>City<input formControlName="city" placeholder="City"></label><label>State<input formControlName="state" placeholder="State"></label></div><p class="error" *ngIf="error()">{{error()}}</p><button [disabled]="form.invalid || loading()">{{loading() ? 'Creating account…' : 'Create account'}}</button></form><p class="switch">Already registered? <a routerLink="/login">Sign in</a></p></div>`,
  styles:[`.form-card{width:min(720px,100%)}h2{font-size:32px;margin:0}.subtitle{color:#66736d;margin:8px 0 22px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}label{display:grid;gap:7px;font-weight:650;color:#31443c}small{display:inline;font-weight:400;color:#809087}input{height:46px;border:1px solid #d7e0db;border-radius:9px;padding:0 12px;font-size:16px;background:white}input:focus{outline:2px solid #a7d6bf;border-color:#35a675}button{width:100%;height:48px;margin-top:18px;border:0;border-radius:9px;background:#1d7554;color:white;font-weight:700;cursor:pointer}button:disabled{opacity:.55}.error{color:#a83a3a;background:#fff1f1;padding:10px;border-radius:8px;margin:12px 0 0}.switch{text-align:center;color:#66736d;margin-top:18px}.switch a{color:#1d7554;font-weight:700}@media(max-width:650px){h2{font-size:25px}.grid{grid-template-columns:1fr}}`]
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
