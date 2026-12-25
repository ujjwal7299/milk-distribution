import { Component, inject } from '@angular/core';
import { NgIf } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../features/auth/services/auth.service';
import { PwaInstallService } from '../../core/services/pwa-install.service';
import { ThemeService } from '../../core/services/theme.service';

@Component({
  standalone: true,
  selector: 'app-dashboard-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgIf],
  template: `
    <div class="shell" [class.admin-shell]="auth.isAdmin()">
      <aside class="sidebar" *ngIf="!auth.isAdmin()">
        <div class="brand">
          <img class="brand-badge" src="icons/cow-logo.png" alt="PureDairy cow logo">
          <div>
            <h2>PureDairy</h2>
            <small>Smart Dairy &amp; Milk Ledger</small>
          </div>
        </div>
        <nav *ngIf="!auth.isAdmin()">
          <a routerLink="/dashboard" routerLinkActive="active" [routerLinkActiveOptions]="{exact:true}">Dashboard</a>
          <a routerLink="/customers" routerLinkActive="active">Customers</a>
          <a routerLink="/deliveries" routerLinkActive="active">Deliveries</a>
          <a routerLink="/billing" routerLinkActive="active">Billing</a>
          <a routerLink="/payments" routerLinkActive="active">Payments</a>
          <a routerLink="/reports" routerLinkActive="active">Reports</a>
          <a routerLink="/settings" routerLinkActive="active">Settings</a>
        </nav>
        <nav *ngIf="auth.isAdmin()">
          <a routerLink="/admin" routerLinkActive="active">Suppliers &amp; Payments</a>
        </nav>
        <div class="sidebar-foot">Built by <strong>Ujjwal Singh</strong></div>
      </aside>

      <div class="drawer-backdrop" *ngIf="menuOpen" (click)="closeMenu()"></div>
      <aside class="mobile-drawer" *ngIf="!auth.isAdmin()" [class.open]="menuOpen">
        <div class="drawer-head">
          <div class="brand">
            <img class="brand-badge" src="icons/cow-logo.png" alt="PureDairy cow logo">
            <strong>PureDairy</strong>
          </div>
          <button type="button" (click)="closeMenu()" aria-label="Close menu">×</button>
        </div>
        <nav *ngIf="!auth.isAdmin()">
          <a routerLink="/dashboard" routerLinkActive="active" [routerLinkActiveOptions]="{exact:true}" (click)="closeMenu()">Dashboard</a>
          <a routerLink="/customers" routerLinkActive="active" (click)="closeMenu()">Customers</a>
          <a routerLink="/deliveries" routerLinkActive="active" (click)="closeMenu()">Deliveries</a>
          <a routerLink="/billing" routerLinkActive="active" (click)="closeMenu()">Billing</a>
          <a routerLink="/payments" routerLinkActive="active" (click)="closeMenu()">Payments</a>
          <a routerLink="/reports" routerLinkActive="active" (click)="closeMenu()">Reports</a>
          <a routerLink="/settings" routerLinkActive="active" (click)="closeMenu()">Settings</a>
        </nav>
        <nav *ngIf="auth.isAdmin()">
          <a routerLink="/admin" routerLinkActive="active" (click)="closeMenu()">Suppliers &amp; Payments</a>
        </nav>
        <div class="sidebar-foot">Built by <strong>Ujjwal Singh</strong></div>
      </aside>

      <main>
        <header>
          <div class="header-left">
            <button *ngIf="!auth.isAdmin()" type="button" class="menu-btn" (click)="toggleMenu()" aria-label="Open menu">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>
            </button>
            <img *ngIf="auth.isAdmin()" class="header-logo" src="icons/cow-logo.png" alt="PureDairy">
            <strong>{{auth.isAdmin() ? 'PureDairy Admin' : 'Supplier Dashboard'}}</strong>
          </div>
          <div class="header-actions">
            <a
              *ngIf="!auth.isAdmin() && auth.getSupplier() as sup"
              class="plan-pill"
              [class.trial]="sup.subscription_status === 'trial'"
              [routerLink]="['/recharge']"
              [queryParams]="{email: sup.email}"
              title="View or extend plan"
            >
              {{sup.subscription_status === 'trial' ? 'Trial' : 'Active'}} · {{sup.remaining_days ?? 0}}d left
            </a>
            <button
              *ngIf="pwa.canInstall()"
              type="button"
              class="install-btn"
              (click)="pwa.install()"
              title="Install PureDairy App"
            >
              Install App
            </button>
            <button
              type="button"
              class="theme-btn"
              (click)="toggleTheme()"
              [attr.aria-label]="theme.isDark() ? 'Switch to light mode' : 'Switch to dark mode'"
              [title]="theme.isDark() ? 'Switch to light mode' : 'Switch to dark mode'"
            >
              <svg *ngIf="!theme.isDark()" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
              <svg *ngIf="theme.isDark()" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
              <span class="theme-label">{{theme.isDark() ? 'Light' : 'Dark'}}</span>
            </button>
            <button type="button" class="logout-btn" (click)="logout()">Logout</button>
          </div>
        </header>
        <section class="content"><router-outlet /></section>
      </main>

      <nav class="bottom-nav" *ngIf="!auth.isAdmin()" aria-label="Quick navigation">
        <a routerLink="/dashboard" routerLinkActive="active" [routerLinkActiveOptions]="{exact:true}">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>
          <span>Home</span>
        </a>
        <a routerLink="/customers" routerLinkActive="active">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 19.5c0-3 3-5 6.5-5s6.5 2 6.5 5"/><circle cx="17" cy="9" r="2.5"/><path d="M17.5 14.5c2.2.4 4 1.8 4 4.5"/></svg>
          <span>Customers</span>
        </a>
        <a routerLink="/billing" routerLinkActive="active">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="9" y1="12" x2="15" y2="12"/></svg>
          <span>Billing</span>
        </a>
        <a routerLink="/payments" routerLinkActive="active">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2.5"/><line x1="2" y1="10" x2="22" y2="10"/></svg>
          <span>Payments</span>
        </a>
        <a routerLink="/settings" routerLinkActive="active">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 0 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 0 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 0 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 0 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9c.3.7 1 1.1 1.7 1.1H21a2 2 0 0 1 0 4h-.2a1.7 1.7 0 0 0-1.4 1z"/></svg>
          <span>Settings</span>
        </a>
      </nav>
    </div>`,
  styles: [
    `.shell{min-height:100vh;display:grid;grid-template-columns:248px 1fr}`,
    `.shell.admin-shell{grid-template-columns:1fr}`,
    `.header-logo{width:32px;height:32px;border-radius:8px;object-fit:cover;background:#17694a}`,
    `.sidebar{background:linear-gradient(180deg,#0f3628 0%,#144533 100%);color:white;padding:22px 18px;display:flex;flex-direction:column}`,
    `.sidebar-foot{margin-top:auto;padding-top:18px;border-top:1px solid rgba(255,255,255,.12);font-size:12px;color:#a8c8b9}`,
    `.sidebar-foot strong{color:white}`,
    `.brand{display:flex;align-items:center;gap:11px}`,
    `.brand-badge{width:40px;height:40px;border-radius:11px;display:block;object-fit:cover;background:#17694a;flex:0 0 auto}`,
    `.sidebar h2{font-size:17px;margin:0;line-height:1.2}`,
    `.sidebar small{color:#a8c8b9;font-size:12px}`,
    `.sidebar nav,.mobile-drawer nav{display:grid;gap:6px;margin-top:26px}`,
    `.sidebar nav a,.mobile-drawer nav a{color:#cfe2d9;text-decoration:none;padding:11px 13px;border-radius:10px;cursor:pointer;font-weight:550;font-size:14px}`,
    `.sidebar nav a:hover,.mobile-drawer nav a:hover{background:rgba(255,255,255,.08);color:white}`,
    `.sidebar nav a.active,.mobile-drawer nav a.active{background:#1e7a55;color:white;box-shadow:0 2px 8px rgba(0,0,0,.15)}`,
    `main{background:var(--bg);min-width:0}`,
    `header{height:64px;display:flex;align-items:center;justify-content:space-between;padding:0 28px;background:var(--header-bg);backdrop-filter:blur(8px);border-bottom:1px solid var(--border);position:sticky;top:0;z-index:15}`,
    `.header-left{display:flex;align-items:center;gap:10px;font-size:16px}`,
    `.header-actions{display:flex;align-items:center;gap:8px}`,
    `.plan-pill{display:inline-flex;align-items:center;text-decoration:none;border-radius:999px;padding:6px 11px;font-size:12px;font-weight:700;background:var(--brand-soft);color:var(--brand);border:1px solid var(--border-strong);white-space:nowrap}`,
    `.plan-pill.trial{background:#fef3c7;color:#92400e;border-color:#fcd34d}`,
    `.menu-btn{display:none;border:1px solid var(--border);background:var(--surface);color:var(--brand-dark);border-radius:10px;width:40px;height:40px;cursor:pointer}`,
    `.theme-btn{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--border);background:var(--surface);color:var(--text);border-radius:10px;padding:8px 12px;font-weight:650;font-size:13px;cursor:pointer;min-height:40px}`,
    `.install-btn{border:0;background:var(--brand);color:white;border-radius:10px;padding:8px 12px;font-weight:700;font-size:13px;cursor:pointer;min-height:40px}`,
    `.install-btn:hover{background:var(--brand-hover)}`,
    `.theme-btn:hover{background:var(--brand-soft);border-color:var(--border-strong)}`,
    `.logout-btn{border:1px solid var(--border);background:var(--surface);color:var(--brand);border-radius:10px;padding:8px 14px;font-weight:650;cursor:pointer;min-height:40px}`,
    `.logout-btn:hover{background:var(--brand-soft);border-color:var(--border-strong)}`,
    `.content{padding:26px 28px;max-width:1360px}`,
    `.drawer-backdrop,.mobile-drawer,.bottom-nav{display:none}`,
    `@media(max-width:768px){.shell{grid-template-columns:1fr}.sidebar{display:none}header{height:56px;padding:0 14px}.menu-btn{display:grid;place-items:center}.theme-btn{padding:6px 10px;min-height:38px}.theme-label{display:none}.logout-btn{padding:6px 12px;min-height:38px;font-size:13px}.content{padding:16px 14px calc(86px + env(safe-area-inset-bottom))}.drawer-backdrop{display:block;position:fixed;inset:0;background:rgba(15,36,28,.45);backdrop-filter:blur(2px);z-index:40}.mobile-drawer{display:flex;flex-direction:column;position:fixed;top:0;left:0;bottom:0;width:265px;max-width:82vw;background:linear-gradient(180deg,#0f3628 0%,#144533 100%);color:white;padding:18px;z-index:50;transform:translateX(-100%);transition:transform .2s ease}.mobile-drawer.open{transform:translateX(0)}.drawer-head{display:flex;justify-content:space-between;align-items:center}.drawer-head strong{font-size:17px}.drawer-head button{border:0;background:rgba(255,255,255,.1);border-radius:10px;color:white;font-size:22px;width:38px;height:38px;cursor:pointer}.bottom-nav{display:grid;grid-template-columns:repeat(5,1fr);position:fixed;left:0;right:0;bottom:0;background:var(--nav-bg);backdrop-filter:blur(10px);border-top:1px solid var(--border);padding:6px 6px calc(6px + env(safe-area-inset-bottom));z-index:35;box-shadow:0 -4px 16px rgba(15,54,40,.06)}.bottom-nav a{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;text-decoration:none;color:var(--muted);font-size:11px;font-weight:600;padding:6px 2px;border-radius:10px;min-height:52px}.bottom-nav a.active{color:var(--brand);background:var(--brand-soft)}}`
  ]
})
export class DashboardLayoutComponent {
  readonly auth = inject(AuthService);
  private router = inject(Router);
  readonly theme = inject(ThemeService);
  readonly pwa = inject(PwaInstallService);
  menuOpen = false;

  toggleTheme(): void {
    this.theme.toggle();
  }

  toggleMenu(): void {
    this.menuOpen = !this.menuOpen;
  }

  closeMenu(): void {
    this.menuOpen = false;
  }

  logout(): void {
    this.closeMenu();
    this.auth.logout().subscribe({
      next: () => this.router.navigate(['/login']),
      error: () => this.router.navigate(['/login'])
    });
  }
}
