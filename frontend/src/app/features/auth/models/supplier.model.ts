export interface Supplier {
  id: string;
  full_name: string;
  business_name?: string;
  email: string;
  mobile_number: string;
  address?: string;
  city?: string;
  state?: string;
  account_status: string;
  is_admin?: boolean;
  subscription_status?: string;
  subscription_expires_at?: string | null;
  remaining_days?: number;
}
