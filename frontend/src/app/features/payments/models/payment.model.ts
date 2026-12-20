export interface PaymentFormValue {
  customer_id: string;
  amount: number;
  payment_date: string;
  payment_method: 'cash' | 'upi' | 'bank_transfer';
  transaction_reference: string;
}
