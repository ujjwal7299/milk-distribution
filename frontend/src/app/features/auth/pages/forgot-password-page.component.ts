import { Component, inject, signal } from '@angular/core';
import { NgIf } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, NgIf],
  template: `
    <div class="form-card">
      <h2>Reset password</h2>
      <p class="subtitle">
        {{step() === 'email' ? 'Enter your registered email to receive a 6-digit reset code.' : 'Enter the 6-digit code sent to ' + sentEmail() + ' and choose a new password.'}}
      </p>

      <form *ngIf="step() === 'email'" [formGroup]="emailForm" (ngSubmit)="requestCode()">
        <label>
          Email
          <input type="email" formControlName="email" placeholder="you@business.com">
        </label>
        <p class="error" *ngIf="error()">{{error()}}</p>
        <button [disabled]="emailForm.invalid || loading()">
          {{loading() ? 'Sending code…' : 'Send reset code'}}
        </button>
      </form>

      <form *ngIf="step() === 'reset'" [formGroup]="resetForm" (ngSubmit)="submitReset()">
        <label>
          6-digit reset code
          <input type="text" inputmode="numeric" maxlength="6" formControlName="otp" placeholder="123456">
        </label>
        <label>
          New password
          <input type="password" formControlName="new_password" placeholder="Minimum 8 characters">
        </label>
        <label>
          Confirm new password
          <input type="password" formControlName="confirm_password" placeholder="Re-enter new password">
        </label>
        <p class="info" *ngIf="info()">{{info()}}</p>
        <p class="error" *ngIf="error()">{{error()}}</p>
        <button [disabled]="resetForm.invalid || loading()">
          {{loading() ? 'Updating password…' : 'Update password'}}
        </button>
        <button type="button" class="secondary" (click)="backToEmail()" [disabled]="loading()">
          Resend or change email
        </button>
      </form>

      <p class="switch">Remembered your password? <a routerLink="/login">Sign in</a></p>
    </div>
  `,
  styles: [`
    .form-card{width:min(440px,100%);background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:28px;box-shadow:var(--shadow-sm)}
    h2{font-size:28px;margin:0;letter-spacing:-0.01em}
    .subtitle{color:var(--muted);margin:6px 0 22px;line-height:1.45}
    form{display:grid;gap:16px}
    label{display:grid;gap:7px;font-weight:600;font-size:14px;color:var(--text)}
    input{height:48px;border:1px solid var(--border-strong);border-radius:10px;padding:0 13px;font-size:16px;background:white}
    button{height:48px;border:0;border-radius:10px;background:var(--brand);color:white;font-weight:700;cursor:pointer}
    button:hover:not(:disabled){background:var(--brand-hover)}
    button:disabled{opacity:.55}
    button.secondary{background:var(--surface-muted);color:var(--brand);border:1px solid var(--border-strong)}
    .info{color:var(--brand);background:var(--brand-soft);padding:10px 12px;border-radius:10px;margin:0;font-size:14px}
    .error{color:var(--danger);background:var(--danger-soft);padding:10px 12px;border-radius:10px;margin:0;font-size:14px}
    .switch{text-align:center;color:var(--muted);margin:18px 0 0;font-size:14px}
    .switch a{color:var(--brand);font-weight:700;text-decoration:none}
    @media(max-width:600px){.form-card{padding:22px 18px}h2{font-size:24px}}
  `]
})
export class ForgotPasswordPageComponent {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);

  step = signal<'email' | 'reset'>('email');
  sentEmail = signal('');
  loading = signal(false);
  info = signal('');
  error = signal('');

  emailForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]]
  });

  resetForm = this.fb.nonNullable.group({
    otp: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
    new_password: ['', [Validators.required, Validators.minLength(8)]],
    confirm_password: ['', [Validators.required, Validators.minLength(8)]]
  });

  requestCode(): void {
    if (this.emailForm.invalid || this.loading()) return;
    const email = this.emailForm.getRawValue().email.trim();
    this.loading.set(true);
    this.error.set('');
    this.info.set('');

    this.auth.forgotPassword(email).subscribe({
      next: res => {
        this.sentEmail.set(email);
        this.step.set('reset');
        this.info.set(res.message || 'Check your email for the 6-digit reset code.');
        this.loading.set(false);
      },
      error: err => {
        this.error.set(err.error?.message || 'Unable to send reset code.');
        this.loading.set(false);
      }
    });
  }

  submitReset(): void {
    if (this.resetForm.invalid || this.loading()) return;
    const { otp, new_password, confirm_password } = this.resetForm.getRawValue();
    if (new_password !== confirm_password) {
      this.error.set('Passwords do not match.');
      return;
    }

    this.loading.set(true);
    this.error.set('');
    this.info.set('');
    this.auth.resetPassword({
      email: this.sentEmail(),
      otp: otp.trim(),
      new_password
    }).subscribe({
      next: () => {
        this.loading.set(false);
        this.router.navigate(['/login'], { queryParams: { reset: '1' } });
      },
      error: err => {
        this.error.set(err.error?.errors?.otp || err.error?.message || 'Unable to reset password.');
        this.loading.set(false);
      }
    });
  }

  backToEmail(): void {
    this.step.set('email');
    this.error.set('');
    this.info.set('');
  }
}
