import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap, timeout } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiResponse } from '../../../core/models/api-response.model';
import { DataCacheService } from '../../../core/services/data-cache.service';
import { Supplier } from '../../auth/models/supplier.model';

export interface CustomerPricePreview {
  id: string;
  name: string;
  milk_type: string;
  status: 'active' | 'inactive';
  individual_milk_price: number;
}

export interface PriceHikeHistoryItem {
  amount: number;
  status: 'all' | 'active';
  milk_type: string;
  updated_count: number;
  applied_at: string;
}

export interface SettingsData {
  supplier: Supplier;
  total_customers: number;
  active_customers: number;
  milk_types: string[];
  customer_previews: CustomerPricePreview[];
  price_hikes: PriceHikeHistoryItem[];
  updated_count?: number;
  amount?: number;
}

export interface PriceHikePayload {
  amount: number;
  status: 'all' | 'active';
  milk_type: string;
}

export interface SupplierProfileUpdatePayload {
  full_name: string;
  business_name: string;
  mobile_number: string;
  email: string;
  address: string;
  city: string;
  state: string;
}

@Injectable({ providedIn: 'root' })
export class SettingsService {
  private http = inject(HttpClient);
  private cache = inject(DataCacheService);
  private url = `${environment.apiUrl}/settings`;

  getCached(): SettingsData | null {
    return this.cache.get<SettingsData>('settings');
  }

  get(): Observable<ApiResponse<SettingsData>> {
    return this.http.get<ApiResponse<SettingsData>>(this.url, { withCredentials: true }).pipe(
      timeout(15000),
      tap(res => { if (res.data) this.cache.set('settings', res.data); })
    );
  }

  applyPriceHike(payload: PriceHikePayload): Observable<ApiResponse<SettingsData>> {
    return this.http.post<ApiResponse<SettingsData>>(`${this.url}/price-hike`, payload, { withCredentials: true }).pipe(
      timeout(15000),
      tap(res => {
        if (res.data) this.cache.set('settings', res.data);
        this.cache.invalidate(['customers', 'customer-detail:', 'dashboard']);
      })
    );
  }

  updateProfile(payload: SupplierProfileUpdatePayload): Observable<ApiResponse<{ supplier: Supplier }>> {
    return this.http.put<ApiResponse<{ supplier: Supplier }>>(`${this.url}/profile`, payload, { withCredentials: true }).pipe(
      timeout(15000),
      tap(res => {
        const cached = this.getCached();
        if (cached && res.data?.supplier) {
          this.cache.set('settings', { ...cached, supplier: res.data.supplier });
        }
      })
    );
  }
}
