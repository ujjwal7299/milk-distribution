import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { DataCacheService } from '../services/data-cache.service';

export const subscriptionInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const cache = inject(DataCacheService);

  return next(req).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 403 && err.error?.errors?.code === 'SUBSCRIPTION_REQUIRED') {
        const email = err.error?.errors?.email || '';
        localStorage.removeItem('supplier');
        cache.setNamespace(null);
        router.navigate(['/recharge'], { queryParams: email ? { email } : {} });
      }
      return throwError(() => err);
    })
  );
};
