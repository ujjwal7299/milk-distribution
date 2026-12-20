# Setup

## Requirements

- Node.js 20+
- Angular CLI 22+
- Python 3.11+
- MongoDB Atlas or local MongoDB

## Frontend

```powershell
cd frontend
npm install
npm start
```

## Backend

Copy `backend/.env.example` to `backend/.env`, set `MONGODB_URI`, `MONGODB_DATABASE`, and a strong `JWT_SECRET`, then run:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe scripts/setup_database.py
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8080 --reload
```

## Password reset

Password changes are unavailable on the website. Administrators run:

```powershell
cd backend
.\.venv\Scripts\python.exe scripts/reset_supplier_password.py supplier@example.com
```
