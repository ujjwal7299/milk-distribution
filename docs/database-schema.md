# MongoDB Collections

All collections containing supplier business data include `supplier_id`.

- suppliers: account, password_hash, account_status, token_version, timestamps
- customers: supplier_id, name, mobile, address, milk types/prices, schedule, status
- milk_types: supplier_id, name, unit, active state
- deliveries: supplier_id, customer_id, date, slot, milk type, quantity, historical price in paise, amount in paise, status
- payments: supplier_id, customer_id, date, amount in paise, method, reference
- monthly_bills: supplier_id, customer_id, billing_period, snapshots, paid amount and balance in paise
- supplier_settings: supplier_id, singleton supplier configuration
- activity_logs: supplier_id, activity, description, timestamp

Unique and compound indexes are created by `backend/scripts/setup_database.php`.
