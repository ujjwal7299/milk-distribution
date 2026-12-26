import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiResponse } from '../../../core/models/api-response.model';
import { RechargeRequestItem } from '../../subscription/services/subscription.service';

export interface AdminSupplierItem {
  id: string;
  full_name: string;
  business_name: string;
  email: string;
  mobile_number: string;
  address?: string;
  city: string;
  state: string;
  account_status: string;
  subscription_status: string;
  subscription_expires_at?: string | null;
  remaining_days?: number;
  created_at?: string;
  updated_at?: string;
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private http = inject(HttpClient);

  listRecharges(status = 'pending', search = ''): Observable<ApiResponse<RechargeRequestItem[]>> {
    return this.http.get<ApiResponse<RechargeRequestItem[]>>(`${environment.apiUrl}/admin/recharges`, {
      params: { status, search },
      withCredentials: true,
    });
  }

  approveRecharge(requestId: string): Observable<ApiResponse<{ request: RechargeRequestItem; supplier: AdminSupplierItem }>> {
    return this.http.post<ApiResponse<{ request: RechargeRequestItem; supplier: AdminSupplierItem }>>(
      `${environment.apiUrl}/admin/recharges/${requestId}/approve`,
      {},
      { withCredentials: true }
    );
  }

  rejectRecharge(requestId: string, reason: string): Observable<ApiResponse<RechargeRequestItem>> {
    return this.http.post<ApiResponse<RechargeRequestItem>>(
      `${environment.apiUrl}/admin/recharges/${requestId}/reject`,
      { reason },
      { withCredentials: true }
    );
  }

  listSuppliers(search = ''): Observable<ApiResponse<AdminSupplierItem[]>> {
    return this.http.get<ApiResponse<AdminSupplierItem[]>>(`${environment.apiUrl}/admin/suppliers`, {
      params: { search },
      withCredentials: true,
    });
  }

  activateSupplier(supplierId: string, days?: number): Observable<ApiResponse<AdminSupplierItem>> {
    return this.http.post<ApiResponse<AdminSupplierItem>>(
      `${environment.apiUrl}/admin/suppliers/${supplierId}/activate`,
      days ? { days } : {},
      { withCredentials: true }
    );
  }

  deactivateSupplier(supplierId: string): Observable<ApiResponse<AdminSupplierItem>> {
    return this.http.post<ApiResponse<AdminSupplierItem>>(
      `${environment.apiUrl}/admin/suppliers/${supplierId}/deactivate`,
      {},
      { withCredentials: true }
    );
  }

  toggleAccountStatus(supplierId: string): Observable<ApiResponse<AdminSupplierItem>> {
    return this.http.post<ApiResponse<AdminSupplierItem>>(
      `${environment.apiUrl}/admin/suppliers/${supplierId}/toggle-account`,
      {},
      { withCredentials: true }
    );
  }
}
