export interface ReportCustomer {
  id: string;
  name: string;
  mobile: string;
  status: string;
  milk_type: string;
}

export interface CustomerReportDay {
  date: string;
  milk_quantity_liters: number;
  milk_amount_paise: number;
  milk_amount: number;
  paid_paise: number;
  paid_amount: number;
  remaining_balance_paise: number;
  remaining_balance: number;
  delivery_count: number;
  payments: Array<{
    amount_paise: number;
    payment_method: string;
    transaction_reference: string;
  }>;
}

export interface CustomerReport {
  customer: {
    id: string;
    name: string;
    mobile: string;
    address: string;
    status: string;
    milk_type: string;
  };
  period_start: string;
  period_end: string;
  opening_balance_paise: number;
  opening_balance: number;
  total_milk_liters: number;
  total_milk_amount_paise: number;
  total_milk_amount: number;
  total_paid_paise: number;
  total_paid: number;
  closing_balance_paise: number;
  closing_balance: number;
  days: CustomerReportDay[];
}
