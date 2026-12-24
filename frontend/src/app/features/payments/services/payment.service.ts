import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap, timeout } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiResponse } from '../../../core/models/api-response.model';
import { DataCacheService } from '../../../core/services/data-cache.service';

export interface Payment {
  id: string;
  customer_id: string;
  customer_name: string;
  amount: number;
  amount_paise: number;
  payment_date: string;
  payment_method: 'cash' | 'upi' | 'bank_transfer';
  transaction_reference: string;
}

export interface PaymentData {
  payments: Payment[];
  total_paid_paise: number;
  total_outstanding_paise: number;
  total_advance_paise?: number;
  customer_balances: Array<{ customer_id: string; customer_name: string; paid_paise: number; outstanding_paise: number; advance_paise?: number }>;
}

export interface PaymentCreateResult {
  payment: Payment;
  outstanding_paise: number;
  advance_paise?: number;
}

@Injectable({ providedIn: 'root' })
export class PaymentService {
  private http = inject(HttpClient);
  private cache = inject(DataCacheService);
  private url = `${environment.apiUrl}/payments`;

  getCached(date = ''): PaymentData | null {
    return this.cache.get<PaymentData>(`payments:${date || 'all'}`);
  }

  list(customerId = '', search = '', date = ''): Observable<ApiResponse<PaymentData>> {
    const params = new URLSearchParams();
    if (customerId) params.set('customer_id', customerId);
    if (search) params.set('search', search);
    if (date) params.set('date', date);
    return this.http.get<ApiResponse<PaymentData>>(`${this.url}${params.size ? '?' + params.toString() : ''}`, { withCredentials: true }).pipe(
      timeout(15000),
      tap(res => { if (!customerId && !search && res.data) this.cache.set(`payments:${date || 'all'}`, res.data); })
    );
  }

  create(payload: { customer_id: string; amount: number; payment_date: string; payment_method: string; transaction_reference: string }): Observable<ApiResponse<PaymentCreateResult>> {
    return this.http.post<ApiResponse<PaymentCreateResult>>(this.url, payload, { withCredentials: true }).pipe(
      timeout(15000),
      tap(() => this.cache.invalidate(['payments', 'dashboard', 'billing', 'customer-detail:']))
    );
  }

  delete(id: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.url}/${id}`, { withCredentials: true }).pipe(
      timeout(15000),
      tap(() => this.cache.invalidate(['payments', 'dashboard', 'billing', 'customer-detail:']))
    );
  }
}
