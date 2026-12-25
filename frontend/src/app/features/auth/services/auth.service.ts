import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiResponse } from '../../../core/models/api-response.model';
import { DataCacheService } from '../../../core/services/data-cache.service';
import { Supplier } from '../models/supplier.model';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private cache = inject(DataCacheService);

  constructor() {
    this.cache.setNamespace(this.getSupplier()?.id || null);
  }

  sendRegistrationOtp(payload: { email: string; mobile_number: string; full_name: string }): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(`${environment.apiUrl}/auth/register/send-otp`, payload);
  }

  register(payload: Record<string, string>): Observable<ApiResponse<Supplier>> {
    return this.http.post<ApiResponse<Supplier>>(`${environment.apiUrl}/auth/register`, payload, { withCredentials: true })
      .pipe(tap(result => {
        const sub = result.data?.subscription_status;
        if (result.data?.is_admin || sub === 'active' || sub === 'trial') {
          this.storeSupplier(result.data);
        }
      }));
  }

  login(payload: { email: string; password: string }): Observable<ApiResponse<Supplier>> {
    return this.http.post<ApiResponse<Supplier>>(`${environment.apiUrl}/auth/login`, payload, { withCredentials: true })
      .pipe(tap(result => this.storeSupplier(result.data)));
  }

  logout(): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(`${environment.apiUrl}/auth/logout`, {}, { withCredentials: true })
      .pipe(tap(() => {
        localStorage.removeItem('supplier');
        this.cache.setNamespace(null);
      }));
  }

  forgotPassword(email: string): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(`${environment.apiUrl}/auth/forgot-password`, { email });
  }

  resetPassword(payload: { email: string; otp: string; new_password: string }): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(`${environment.apiUrl}/auth/reset-password`, payload);
  }

  storeSupplier(supplier: Supplier): void {
    if (supplier) {
      localStorage.setItem('supplier', JSON.stringify(supplier));
      this.cache.setNamespace(supplier.id);
    }
  }

  getSupplier(): Supplier | null {
    const value = localStorage.getItem('supplier');
    return value ? JSON.parse(value) as Supplier : null;
  }

  isAuthenticated(): boolean {
    return this.getSupplier() !== null;
  }

  isAdmin(): boolean {
    return Boolean(this.getSupplier()?.is_admin);
  }
}
