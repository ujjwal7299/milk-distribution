import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiResponse } from '../../../core/models/api-response.model';

export interface RechargeRequestItem {
  id: string;
  supplier_id: string;
  supplier_name: string;
  business_name: string;
  mobile: string;
  email: string;
  amount: number;
  months?: number;
  plan_days?: number;
  utr_number: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string;
  created_at?: string;
  reviewed_at?: string | null;
}

export interface SubscriptionStatusResponse {
  email: string;
  full_name: string;
  is_admin: boolean;
  subscription_status: string;
  subscription_expires_at?: string | null;
  remaining_days: number;
  plan_amount: number;
  plan_days: number;
  selected_months: number;
  selected_amount: number;
  selected_days: number;
  upi_id: string;
  upi_payee_name: string;
  upi_uri: string;
  latest_request: RechargeRequestItem | null;
}

@Injectable({ providedIn: 'root' })
export class SubscriptionService {
  private http = inject(HttpClient);

  getStatus(email: string, months = 1): Observable<ApiResponse<SubscriptionStatusResponse>> {
    return this.http.get<ApiResponse<SubscriptionStatusResponse>>(
      `${environment.apiUrl}/subscription/status`,
      { params: { email, months: String(months) } }
    );
  }

  submitUtr(email: string, utr_number: string, months = 1): Observable<ApiResponse<RechargeRequestItem>> {
    return this.http.post<ApiResponse<RechargeRequestItem>>(
      `${environment.apiUrl}/subscription/submit-utr`,
      { email, utr_number, months }
    );
  }
}
