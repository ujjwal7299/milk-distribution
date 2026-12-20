import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, timeout } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiResponse } from '../../../core/models/api-response.model';
import { CustomerReport, ReportCustomer } from '../models/customer-report.model';

@Injectable({ providedIn: 'root' })
export class CustomerReportService {
  private http = inject(HttpClient);
  private url = `${environment.apiUrl}/reports/customers`;

  list(search = ''): Observable<ApiResponse<ReportCustomer[]>> {
    const query = search ? `?search=${encodeURIComponent(search)}` : '';
    return this.http.get<ApiResponse<ReportCustomer[]>>(`${this.url}${query}`, { withCredentials: true }).pipe(timeout(15000));
  }

  detail(customerId: string): Observable<ApiResponse<CustomerReport>> {
    return this.http.get<ApiResponse<CustomerReport>>(`${this.url}/${encodeURIComponent(customerId)}`, { withCredentials: true }).pipe(timeout(20000));
  }
}
