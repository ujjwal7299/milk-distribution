import { Component, inject, signal } from '@angular/core';
import { NgFor } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { ThemeService } from '../../core/services/theme.service';

@Component({
  selector: 'app-auth-layout',
  standalone: true,
  imports: [RouterOutlet, NgFor],
  template: `
    <main class="auth-layout">
      <section class="brand-panel">
        <div class="brand-top">
          <button
            type="button"
            class="theme-pill"
            (click)="theme.toggle()"
            [attr.aria-label]="theme.isDark() ? 'Switch to light mode' : 'Switch to dark mode'"
          >
            {{theme.isDark() ? '☀ Light' : '☾ Dark'}}
          </button>
        </div>

        <div class="brand-content">
          <div class="brand-logo-wrap" (click)="bounceLogo()" [class.bounce]="bouncing()">
            <img class="brand-mark" src="icons/cow-logo.png" alt="PureDairy cow logo">
          </div>
          <div class="brand-copy">
            <h1>PureDairy</h1>
            <p>{{activeFeature().desc}}</p>
          </div>
        </div>

        <div class="feature-pills" role="tablist" aria-label="PureDairy highlights">
          <button
            type="button"
            *ngFor="let item of features; let i = index"
            class="pill"
            [class.active]="selectedIndex() === i"
            (click)="selectedIndex.set(i)"
          >
            {{item.label}}
          </button>
        </div>
      </section>
      <section class="auth-panel"><router-outlet /></section>
    </main>`,
  styles: [`
    .auth-layout{min-height:100vh;display:grid;grid-template-columns:minmax(320px,44%) 1fr;background:var(--bg)}
    .brand-panel{background:radial-gradient(circle at top right,rgba(46,160,111,.28),transparent 55%),linear-gradient(145deg,#0d3224 0%,#16583e 100%);color:#fff;display:flex;flex-direction:column;justify-content:center;gap:24px;padding:48px 52px;position:relative}
    .brand-top{position:absolute;top:20px;right:20px}
    .theme-pill{border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.1);color:#fff;border-radius:999px;padding:6px 12px;font-size:12px;font-weight:650;cursor:pointer;backdrop-filter:blur(6px)}
    .theme-pill:hover{background:rgba(255,255,255,.2)}
    .brand-content{display:grid;gap:16px}
    .brand-logo-wrap{width:fit-content;cursor:pointer;transition:transform .2s ease}
    .brand-logo-wrap:hover{transform:scale(1.06) rotate(-3deg)}
    .brand-logo-wrap.bounce{transform:scale(1.12) rotate(4deg)}
    .brand-panel h1{margin:0;font-size:38px;letter-spacing:-0.02em;line-height:1.1}
    .brand-panel p{color:#d5e9df;max-width:400px;margin:8px 0 0;line-height:1.5;font-size:15px}
    .brand-mark{display:block;width:64px;height:64px;border-radius:18px;object-fit:cover;background:#17694a;border:2px solid rgba(255,255,255,.22);box-shadow:0 10px 24px rgba(0,0,0,.26)}
    .feature-pills{display:flex;flex-wrap:wrap;gap:8px}
    .pill{border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#dceee4;border-radius:999px;padding:7px 13px;font-size:12px;font-weight:650;cursor:pointer;transition:all .15s ease}
    .pill:hover{background:rgba(255,255,255,.16);color:#fff}
    .pill.active{background:#2ea06f;border-color:#4cd095;color:#fff;box-shadow:0 4px 12px rgba(0,0,0,.2)}
    .auth-panel{display:grid;place-items:center;padding:32px}
    @media(max-width:800px){
      .auth-layout{grid-template-columns:1fr;grid-template-rows:auto 1fr;padding:14px;gap:14px}
      .brand-panel{padding:20px 18px 18px;border-radius:20px;gap:14px;border:1px solid rgba(255,255,255,.14);box-shadow:0 12px 28px rgba(0,0,0,.22)}
      .brand-top{top:14px;right:14px}
      .brand-content{display:flex;align-items:center;gap:14px;padding-right:64px}
      .brand-mark{width:52px;height:52px;border-radius:14px}
      .brand-panel h1{font-size:24px}
      .brand-panel p{font-size:13px;margin:4px 0 0}
      .feature-pills{gap:6px}
      .pill{padding:6px 11px;font-size:11.5px}
      .auth-panel{align-items:start;padding:0 0 24px}
    }
  `]
})
export class AuthLayoutComponent {
  readonly theme = inject(ThemeService);
  readonly selectedIndex = signal(0);
  readonly bouncing = signal(false);

  readonly features = [
    { label: 'Daily Deliveries', desc: 'Mark morning deliveries in one tap and adjust milk quantities anytime.' },
    { label: 'Advances & Dues', desc: 'Track customer dues, opening balances, and advance credits automatically.' },
    { label: 'WhatsApp Reports', desc: 'Generate 45-day PDF statements and share them directly on WhatsApp.' },
  ];

  activeFeature() {
    return this.features[this.selectedIndex()];
  }

  bounceLogo(): void {
    this.bouncing.set(true);
    setTimeout(() => this.bouncing.set(false), 220);
  }
}
