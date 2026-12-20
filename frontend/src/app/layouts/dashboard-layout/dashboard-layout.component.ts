import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../features/auth/services/auth.service';

@Component({
  standalone: true,
  selector: 'app-dashboard-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="shell">
      <aside>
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
      <main>
        <header><strong>Supplier Dashboard</strong><button type="button" (click)="logout()">Logout</button></header>
        <section class="content"><router-outlet /></section>
      </main>
    </div>`,
  styles: [
    `.shell{min-height:100vh;display:grid;grid-template-columns:240px 1fr}`,
    `aside{background:#12372a;color:white;padding:24px}`,
    `aside h2{font-size:20px}`,
    `nav{display:grid;gap:8px;margin-top:32px}`,
    `nav a{color:#dce9e3;text-decoration:none;padding:10px;border-radius:8px;cursor:pointer}`,
    `nav a.active{background:#1d7554;color:white}`,
    `main{background:#f4f7f5}`,
    `header{height:64px;display:flex;align-items:center;justify-content:space-between;padding:0 28px;background:white;border-bottom:1px solid #e5ebe7}`,
    `header button{border:1px solid #d6e1db;background:white;color:#1d7554;border-radius:8px;padding:8px 12px;font-weight:700;cursor:pointer}`,
    `.content{padding:28px}`,
    `@media(max-width:700px){.shell{grid-template-columns:1fr}aside{position:relative}nav{grid-template-columns:repeat(4,1fr)}header{padding:0 16px}}`
  ]
})
export class DashboardLayoutComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  logout(): void {
    this.auth.logout().subscribe({
      next: () => this.router.navigate(['/login']),
      error: () => this.router.navigate(['/login'])
    });
  }
}
