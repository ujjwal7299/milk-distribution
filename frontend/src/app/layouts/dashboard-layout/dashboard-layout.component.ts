import { Component, inject } from '@angular/core';
import { NgIf } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../features/auth/services/auth.service';

@Component({
  standalone: true,
  selector: 'app-dashboard-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgIf],
  template: `
    <div class="shell">
      <aside class="sidebar">
        <h2>Milk Supplier</h2>
        <nav>
          <a routerLink="/dashboard" routerLinkActive="active" [routerLinkActiveOptions]="{exact:true}">Dashboard</a>
          <a routerLink="/customers" routerLinkActive="active">Customers</a>
          <a routerLink="/deliveries" routerLinkActive="active">Deliveries</a>
          <a routerLink="/billing" routerLinkActive="active">Billing</a>
          <a routerLink="/payments" routerLinkActive="active">Payments</a>
          <a routerLink="/reports" routerLinkActive="active">Reports</a>
          <a routerLink="/settings" routerLinkActive="active">Settings</a>
        </nav>
      </aside>

      <div class="drawer-backdrop" *ngIf="menuOpen" (click)="closeMenu()"></div>
      <aside class="mobile-drawer" [class.open]="menuOpen">
        <div class="drawer-head">
          <strong>Milk Supplier</strong>
          <button type="button" (click)="closeMenu()" aria-label="Close menu">×</button>
        </div>
        <nav>
          <a routerLink="/dashboard" routerLinkActive="active" [routerLinkActiveOptions]="{exact:true}" (click)="closeMenu()">Dashboard</a>
          <a routerLink="/customers" routerLinkActive="active" (click)="closeMenu()">Customers</a>
          <a routerLink="/deliveries" routerLinkActive="active" (click)="closeMenu()">Deliveries</a>
          <a routerLink="/billing" routerLinkActive="active" (click)="closeMenu()">Billing</a>
          <a routerLink="/payments" routerLinkActive="active" (click)="closeMenu()">Payments</a>
          <a routerLink="/reports" routerLinkActive="active" (click)="closeMenu()">Reports</a>
          <a routerLink="/settings" routerLinkActive="active" (click)="closeMenu()">Settings</a>
        </nav>
      </aside>

      <main>
        <header>
          <div class="header-left">
            <button type="button" class="menu-btn" (click)="toggleMenu()" aria-label="Open menu">☰</button>
            <strong>Supplier Dashboard</strong>
          </div>
          <button type="button" class="logout-btn" (click)="logout()">Logout</button>
        </header>
        <section class="content"><router-outlet /></section>
      </main>

      <nav class="bottom-nav" aria-label="Quick navigation">
        <a routerLink="/dashboard" routerLinkActive="active" [routerLinkActiveOptions]="{exact:true}">
          <span class="nav-icon">🏠</span><span>Home</span>
        </a>
        <a routerLink="/customers" routerLinkActive="active">
          <span class="nav-icon">👥</span><span>Customers</span>
        </a>
        <a routerLink="/billing" routerLinkActive="active">
          <span class="nav-icon">🧾</span><span>Billing</span>
        </a>
        <a routerLink="/payments" routerLinkActive="active">
          <span class="nav-icon">💳</span><span>Payments</span>
        </a>
        <a routerLink="/settings" routerLinkActive="active">
          <span class="nav-icon">⚙️</span><span>Settings</span>
        </a>
      </nav>
    </div>`,
  styles: [
    `.shell{min-height:100vh;display:grid;grid-template-columns:240px 1fr}`,
    `.sidebar{background:#12372a;color:white;padding:24px}`,
    `.sidebar h2{font-size:20px;margin:0}`,
    `.sidebar nav,.mobile-drawer nav{display:grid;gap:8px;margin-top:28px}`,
    `.sidebar nav a,.mobile-drawer nav a{color:#dce9e3;text-decoration:none;padding:11px 12px;border-radius:8px;cursor:pointer;font-weight:500}`,
    `.sidebar nav a.active,.mobile-drawer nav a.active{background:#1d7554;color:white}`,
    `main{background:#f4f7f5;min-width:0}`,
    `header{height:64px;display:flex;align-items:center;justify-content:space-between;padding:0 28px;background:white;border-bottom:1px solid #e5ebe7;position:sticky;top:0;z-index:15}`,
    `.header-left{display:flex;align-items:center;gap:10px}`,
    `.menu-btn{display:none;border:1px solid #d6e1db;background:white;color:#12372a;border-radius:8px;width:40px;height:40px;font-size:18px;cursor:pointer}`,
    `.logout-btn{border:1px solid #d6e1db;background:white;color:#1d7554;border-radius:8px;padding:8px 14px;font-weight:700;cursor:pointer;min-height:40px}`,
    `.content{padding:28px}`,
    `.drawer-backdrop,.mobile-drawer,.bottom-nav{display:none}`,
    `@media(max-width:768px){.shell{grid-template-columns:1fr}.sidebar{display:none}header{height:56px;padding:0 14px}.menu-btn{display:grid;place-items:center}.logout-btn{padding:6px 12px;min-height:38px;font-size:14px}.content{padding:16px 14px calc(82px + env(safe-area-inset-bottom))}.drawer-backdrop{display:block;position:fixed;inset:0;background:rgba(16,35,28,.45);z-index:40}.mobile-drawer{display:block;position:fixed;top:0;left:0;bottom:0;width:260px;max-width:82vw;background:#12372a;color:white;padding:18px;z-index:50;transform:translateX(-100%);transition:transform .2s ease}.mobile-drawer.open{transform:translateX(0)}.drawer-head{display:flex;justify-content:space-between;align-items:center}.drawer-head strong{font-size:18px}.drawer-head button{border:0;background:none;color:white;font-size:26px;width:40px;height:40px;cursor:pointer}.bottom-nav{display:grid;grid-template-columns:repeat(5,1fr);position:fixed;left:0;right:0;bottom:0;background:white;border-top:1px solid #dce5e0;padding:4px 4px calc(4px + env(safe-area-inset-bottom));z-index:35;box-shadow:0 -2px 10px rgba(0,0,0,.04)}.bottom-nav a{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;text-decoration:none;color:#5f6f67;font-size:11px;font-weight:600;padding:6px 2px;border-radius:8px;min-height:50px}.bottom-nav a.active{color:#1d7554;background:#edf7f2}.nav-icon{font-size:16px;line-height:1}}`
  ]
})
export class DashboardLayoutComponent {
  private auth = inject(AuthService);
  private router = inject(Router);
  menuOpen = false;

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
