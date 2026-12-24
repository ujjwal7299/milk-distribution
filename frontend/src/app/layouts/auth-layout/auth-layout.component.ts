import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-auth-layout',
  standalone: true,
  imports: [RouterOutlet],
  template: `
    <main class="auth-layout">
      <section class="brand-panel">
        <div class="brand-content">
          <img class="brand-mark" src="icons/cow-logo.png" alt="PureDairy cow logo">
          <div>
            <h1>PureDairy</h1>
            <p>Smart Dairy &amp; Milk Ledger — manage daily deliveries, advances, dues, and billing effortlessly.</p>
          </div>
        </div>
      </section>
      <section class="auth-panel"><router-outlet /></section>
    </main>`,
  styles: [`
    .auth-layout{min-height:100vh;display:grid;grid-template-columns:minmax(280px,42%) 1fr;background:var(--bg)}
    .brand-panel{background:linear-gradient(145deg,#0f3628 0%,#1a6346 100%);color:#fff;display:flex;align-items:center;padding:64px}
    .brand-content{display:grid;gap:14px}
    .brand-panel h1{margin:0;font-size:38px;letter-spacing:-0.02em}
    .brand-panel p{color:#c6ddd1;max-width:380px;margin:8px 0 0;line-height:1.5}
    .brand-mark{display:block;width:62px;height:62px;border-radius:16px;object-fit:cover;background:#17694a;flex:0 0 auto;box-shadow:0 6px 18px rgba(0,0,0,.22)}
    .auth-panel{display:grid;place-items:center;padding:32px}
    @media(max-width:800px){
      .auth-layout{grid-template-columns:1fr;grid-template-rows:auto 1fr}
      .brand-panel{padding:20px 18px}
      .brand-content{display:flex;align-items:center;gap:14px}
      .brand-mark{width:44px;height:44px;border-radius:12px;font-size:16px}
      .brand-panel h1{font-size:22px}
      .brand-panel p{font-size:13px;margin:4px 0 0}
      .auth-panel{align-items:start;padding:20px 14px 36px}
    }
  `]
})
export class AuthLayoutComponent {}
