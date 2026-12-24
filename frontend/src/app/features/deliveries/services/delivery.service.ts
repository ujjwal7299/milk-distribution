import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap, timeout } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiResponse } from '../../../core/models/api-response.model';
import { DataCacheService } from '../../../core/services/data-cache.service';
import { Customer } from '../../customers/services/customer.service';

export interface DashboardCustomer extends Customer {
  today_quantity: number;
  today_amount: number;
  distributed_today: boolean;
  total_amount: number;
  paid_amount: number;
  outstanding_amount: number;
  advance_amount?: number;
}

export interface DashboardData {
  active_customers: number;
  today_delivery_liters: number;
  today_sales: number;
  outstanding: number;
  business_date: string;
  customers: DashboardCustomer[];
}

export interface DeliveryRecord {
  id: string;
  customer_id: string;
  customer_name: string;
  milk_type: string;
  delivery_date: string;
  quantity: number;
  unit_price: number;
  amount: number;
  source: string;
}

@Injectable({ providedIn: 'root' })
export class DeliveryService {
  private http = inject(HttpClient);
  private cache = inject(DataCacheService);
  private url = environment.apiUrl;

  getCachedDashboard(): DashboardData | null {
    return this.cache.get<DashboardData>('dashboard');
  }

  setCachedDashboard(data: DashboardData): void {
    this.cache.set('dashboard', data);
  }

  getCachedDeliveries(date = ''): DeliveryRecord[] | null {
    return this.cache.get<DeliveryRecord[]>(`deliveries:${date || 'today'}`);
  }

  dashboard(search = ''): Observable<ApiResponse<DashboardData>> {
    const trimmed = search.trim();
    const params = trimmed ? `?search=${encodeURIComponent(trimmed)}` : '';
    return this.http.get<ApiResponse<DashboardData>>(`${this.url}/dashboard${params}`, { withCredentials: true }).pipe(
      timeout(15000),
      tap(res => { if (!trimmed && res.data) this.cache.set('dashboard', res.data); })
    );
  }

  list(date?: string): Observable<ApiResponse<DeliveryRecord[]>> {
    const params = date ? `?date=${encodeURIComponent(date)}` : '';
    return this.http.get<ApiResponse<DeliveryRecord[]>>(`${this.url}/deliveries${params}`, { withCredentials: true }).pipe(
      timeout(15000),
      tap(res => { if (res.data) this.cache.set(`deliveries:${date || 'today'}`, res.data); })
    );
  }

  distribute(customerId: string): Observable<ApiResponse<DeliveryRecord>> {
    return this.http.post<ApiResponse<DeliveryRecord>>(`${this.url}/deliveries/distribute`, { customer_id: customerId }, { withCredentials: true }).pipe(
      timeout(15000),
      tap(() => this.cache.invalidate(['deliveries:', 'billing', 'payments', 'customer-detail:']))
    );
  }

  adjust(customerId: string, quantity: number): Observable<ApiResponse<DeliveryRecord>> {
    return this.http.post<ApiResponse<DeliveryRecord>>(`${this.url}/deliveries/adjust`, { customer_id: customerId, quantity }, { withCredentials: true }).pipe(
      timeout(15000),
      tap(() => this.cache.invalidate(['deliveries:', 'billing', 'payments', 'customer-detail:']))
    );
  }

  undoToday(customerId: string): Observable<ApiResponse<DeliveryRecord>> {
    return this.http.delete<ApiResponse<DeliveryRecord>>(`${this.url}/deliveries/today/${customerId}`, { withCredentials: true }).pipe(
      timeout(15000),
      tap(() => this.cache.invalidate(['deliveries:', 'billing', 'payments', 'customer-detail:']))
    );
  }
}
