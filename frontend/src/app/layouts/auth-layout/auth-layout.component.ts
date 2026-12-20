import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-auth-layout',
  standalone: true,
  imports: [RouterOutlet],
  template: `<main class="auth-layout"><section class="brand-panel"><div><span class="brand-mark">MS</span><h1>Milk Supplier</h1><p>Manage deliveries, customers and payments with confidence.</p></div></section><section class="auth-panel"><router-outlet /></section></main>`,
  styles: [`
    .auth-layout{min-height:100vh;display:grid;grid-template-columns:minmax(280px,42%) 1fr;background:#f7faf8}.brand-panel{background:#12372a;color:#fff;display:flex;align-items:center;padding:64px}.brand-panel h1{margin:18px 0 8px;font-size:38px}.brand-panel p{color:#bcd3c8;max-width:380px}.brand-mark{display:grid;place-items:center;width:56px;height:56px;border-radius:16px;background:#35a675;font-weight:800;font-size:20px}.auth-panel{display:grid;place-items:center;padding:32px}@media(max-width:800px){.auth-layout{grid-template-columns:1fr}.brand-panel{display:none}.auth-panel{align-items:start;padding-top:48px}}
  `]
})
export class AuthLayoutComponent {}
