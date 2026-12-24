import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap, timeout } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiResponse } from '../../../core/models/api-response.model';
import { DataCacheService } from '../../../core/services/data-cache.service';

export interface Customer {
  id: string;
  name: string;
  mobile: string;
  address: string;
  milk_type: string;
  default_quantity: number;
  individual_milk_price: number;
  opening_balance?: number;
  delivery_schedule: 'daily' | 'morning' | 'evening' | 'custom';
  status: 'active' | 'inactive';
  notes: string;
  created_at?: string;
}

export interface CustomerDetail {
  customer: Customer;
  deliveries: any[];
  payments: any[];
  bills: any[];
  billing?: {
    billed_paise: number;
    billed_amount: number;
    paid_paise: number;
    paid_amount: number;
    due_paise: number;
    due_amount: number;
    advance_paise?: number;
    advance_amount?: number;
  };
}

@Injectable({ providedIn: 'root' })
export class CustomerService {
  private http = inject(HttpClient);
  private cache = inject(DataCacheService);
  private url = `${environment.apiUrl}/customers`;

  getCachedList(): Customer[] | null {
    return this.cache.get<Customer[]>('customers');
  }

  getCachedDetail(id: string): CustomerDetail | null {
    return this.cache.get<CustomerDetail>(`customer-detail:${id}`);
  }

  list(search = '', status = ''): Observable<ApiResponse<Customer[]>> {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (status) params.set('status', status);
    return this.http.get<ApiResponse<Customer[]>>(`${this.url}${params.size ? '?' + params.toString() : ''}`, { withCredentials: true }).pipe(
      timeout(15000),
      tap(res => { if (!search && !status && res.data) this.cache.set('customers', res.data); })
    );
  }

  create(payload: Record<string, unknown>): Observable<ApiResponse<Customer>> {
    return this.http.post<ApiResponse<Customer>>(this.url, payload, { withCredentials: true }).pipe(
      timeout(15000),
      tap(() => this.cache.invalidate(['customers', 'dashboard', 'billing', 'payments', 'settings']))
    );
  }

  detail(id: string): Observable<ApiResponse<CustomerDetail>> {
    return this.http.get<ApiResponse<CustomerDetail>>(`${this.url}/${id}`, { withCredentials: true }).pipe(
      timeout(15000),
      tap(res => { if (res.data) this.cache.set(`customer-detail:${id}`, res.data); })
    );
  }

  update(id: string, payload: Record<string, unknown>): Observable<ApiResponse<Customer>> {
    return this.http.put<ApiResponse<Customer>>(`${this.url}/${id}`, payload, { withCredentials: true }).pipe(
      timeout(15000),
      tap(() => this.cache.invalidate(['customers', `customer-detail:${id}`, 'dashboard', 'billing', 'payments', 'settings']))
    );
  }

  updateStatus(id: string, status: 'active' | 'inactive'): Observable<ApiResponse<Customer>> {
    return this.http.patch<ApiResponse<Customer>>(`${this.url}/${id}/status`, { status }, { withCredentials: true }).pipe(
      timeout(15000),
      tap(() => this.cache.invalidate(['customers', `customer-detail:${id}`, 'dashboard', 'billing', 'settings']))
    );
  }

  delete(id: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.url}/${id}`, { withCredentials: true }).pipe(
      timeout(15000),
      tap(() => this.cache.invalidate(['customers', `customer-detail:${id}`, 'dashboard', 'billing', 'payments', 'settings']))
    );
  }
}
