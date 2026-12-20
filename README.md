# Milk Supplier Management System

Multi-tenant SaaS application for milk suppliers, built with Angular, Python FastAPI, and MongoDB.

## Structure

- `frontend/` — Angular responsive web application
- `backend/` — FastAPI REST API, services, repositories and CLI scripts
- `docs/` — architecture, database and setup documentation

## First milestone

Supplier registration, login, logout, HTTP-only cookie authentication, supplier isolation, MongoDB indexes, and Angular authentication pages are implemented.

## Run

### Frontend

```powershell
cd frontend
npm install
npm start
```

Open `http://localhost:4200`.

### Backend

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe scripts/setup_database.py
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8080 --reload
```

Set `JWT_SECRET` and `MONGODB_URI` in `backend/.env` before starting the API.

## Authentication API

- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/logout`
