import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { AuthLayoutComponent } from './layouts/auth-layout/auth-layout.component';
import { DashboardLayoutComponent } from './layouts/dashboard-layout/dashboard-layout.component';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  {
    path: '', component: AuthLayoutComponent, children: [
      { path: 'login', loadComponent: () => import('./features/auth/pages/login-page.component').then(m => m.LoginPageComponent) },
      { path: 'register', loadComponent: () => import('./features/auth/pages/register-page.component').then(m => m.RegisterPageComponent) },
      { path: 'forgot-password', loadComponent: () => import('./features/auth/pages/forgot-password-page.component').then(m => m.ForgotPasswordPageComponent) }
    ]
  },
  {
    path: '', component: DashboardLayoutComponent, canActivate: [authGuard], children: [
      { path: 'dashboard', loadComponent: () => import('./features/dashboard/pages/dashboard-page.component').then(m => m.DashboardPageComponent) },
      { path: 'customers', loadComponent: () => import('./features/customers/pages/customers-page.component').then(m => m.CustomersPageComponent) },
      { path: 'deliveries', loadComponent: () => import('./features/deliveries/pages/deliveries-page.component').then(m => m.DeliveriesPageComponent) },
      { path: 'billing', loadComponent: () => import('./features/billing/pages/billing-page.component').then(m => m.BillingPageComponent) },
      { path: 'payments', loadComponent: () => import('./features/payments/pages/payments-page.component').then(m => m.PaymentsPageComponent) },
      { path: 'reports', loadComponent: () => import('./features/reports/pages/reports-page.component').then(m => m.ReportsPageComponent) },
      { path: 'settings', loadComponent: () => import('./features/settings/pages/settings-page.component').then(m => m.SettingsPageComponent) }
    ]
  },
  { path: '**', redirectTo: 'login' }
];
