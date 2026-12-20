# API Documentation

## Success

```json
{"success":true,"message":"Supplier registered successfully","data":{}}
```

## Error

```json
{"success":false,"message":"Validation failed","errors":{}}
```

## Registration

`POST /api/v1/auth/register`

Fields: `full_name`, `business_name`, `mobile_number`, `email`, `password`, `address`, `city`, `state`.

## Login

`POST /api/v1/auth/login`

Fields: `email`, `password`.

A JWT is returned internally and also set as an HTTP-only secure-compatible cookie.

## Customer Reports

`GET /api/v1/reports/customers` lists customers belonging to the authenticated supplier. An optional `search` query parameter filters by customer name or mobile number.

`GET /api/v1/reports/customers/{customer_id}` returns a 45-calendar-day statement ending today in the business timezone. Each daily row includes milk quantity, milk charges, payments received, payment references, and the remaining running balance. The response includes opening and closing balances and totals for the period.
