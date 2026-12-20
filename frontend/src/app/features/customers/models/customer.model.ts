export interface CustomerFormValue {
  name: string;
  mobile_number: string;
  address: string;
  milk_type: string;
  default_quantity: number;
  individual_milk_price: number;
  delivery_schedule: 'daily' | 'morning' | 'evening' | 'custom';
  status: 'active' | 'inactive';
  notes: string;
}
