import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap, timeout } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiResponse } from '../../../core/models/api-response.model';
import { DataCacheService } from '../../../core/services/data-cache.service';
import { Payment } from '../../payments/services/payment.service';

export interface BillingCustomer {
  customer_id: string;
  name: string;
  mobile: string;
  milk_type: string;
  status: 'active' | 'inactive';
  billed_paise: number;
  billed_amount: number;
  paid_paise: number;
  paid_amount: number;
  due_paise: number;
  due_amount: number;
  advance_paise?: number;
  advance_amount?: number;
  last_payment_date: string | null;
}

export interface BillingData {
  total_billed_paise: number;
  total_paid_paise: number;
  total_due_paise: number;
  total_advance_paise?: number;
  customers: BillingCustomer[];
}

export interface SettleBillPayload {
  customer_id: string;
  amount: number;
  payment_date: string;
  payment_method: 'cash' | 'upi' | 'bank_transfer';
  transaction_reference: string;
}

export interface SettleBillResult {
  payment: Payment;
  customer: BillingCustomer;
}

@Injectable({ providedIn: 'root' })
export class BillingService {
  private http = inject(HttpClient);
  private cache = inject(DataCacheService);
  private url = `${environment.apiUrl}/billing`;

  getCached(): BillingData | null {
    return this.cache.get<BillingData>('billing');
  }

  setCached(data: BillingData): void {
    this.cache.set('billing', data);
  }

  list(search = ''): Observable<ApiResponse<BillingData>> {
    const trimmed = search.trim();
    const query = trimmed ? `?search=${encodeURIComponent(trimmed)}` : '';
    return this.http.get<ApiResponse<BillingData>>(`${this.url}${query}`, { withCredentials: true }).pipe(
      timeout(15000),
      tap(res => { if (!trimmed && res.data) this.cache.set('billing', res.data); })
    );
  }

  settle(payload: SettleBillPayload): Observable<ApiResponse<SettleBillResult>> {
    return this.http.post<ApiResponse<SettleBillResult>>(`${this.url}/settle`, payload, { withCredentials: true }).pipe(
      timeout(15000),
      tap(() => this.cache.invalidate(['dashboard', 'payments', 'customer-detail:']))
    );
  }
}
