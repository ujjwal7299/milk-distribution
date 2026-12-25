from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from pymongo.errors import PyMongoError

from config.database import close_database, get_database
from config.settings import get_settings
from controllers.admin_controller import router as admin_router
from controllers.auth_controller import router as auth_router
from controllers.billing_controller import router as billing_router
from controllers.customer_controller import router as customer_router
from controllers.delivery_controller import router as delivery_router
from controllers.payment_controller import router as payment_router
from controllers.report_controller import router as report_router
from controllers.settings_controller import router as settings_router
from controllers.subscription_controller import router as subscription_router
from repositories.delivery_repository import DeliveryRepository
from repositories.payment_repository import PaymentRepository
from repositories.supplier_repository import SupplierRepository


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    await close_database()


settings = get_settings()
app = FastAPI(title="Milk Supplier Management API", version="1.0.0", lifespan=lifespan)

app.add_middleware(GZipMiddleware, minimum_size=500)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-CSRF-Token"],
)

app.include_router(auth_router, prefix="/api/v1")
app.include_router(subscription_router, prefix="/api/v1")
app.include_router(admin_router, prefix="/api/v1")
app.include_router(billing_router, prefix="/api/v1")
app.include_router(customer_router, prefix="/api/v1")
app.include_router(delivery_router, prefix="/api/v1")
app.include_router(payment_router, prefix="/api/v1")
app.include_router(report_router, prefix="/api/v1")
app.include_router(settings_router, prefix="/api/v1")


@app.get("/")
async def root():
    return {
        "success": True,
        "message": "Milk Supplier Management API is running",
        "data": {"docs": "/docs", "api_prefix": "/api/v1"},
    }


@app.get("/health")
async def health():
    return {"success": True, "message": "OK", "data": {"status": "healthy"}}


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    errors = {}
    for error in exc.errors():
        field = ".".join(str(part) for part in error["loc"] if part not in ("body", "query"))
        errors[field] = error["msg"]
    return JSONResponse(status_code=422, content={"success": False, "message": "Validation failed", "errors": errors})


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    detail = exc.detail
    if isinstance(detail, dict):
        return JSONResponse(status_code=exc.status_code, content={"success": False, "message": detail.get("message", "Request failed"), "errors": detail.get("errors", {})})
    return JSONResponse(status_code=exc.status_code, content={"success": False, "message": str(detail), "errors": {}})


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    if isinstance(exc, PyMongoError):
        return JSONResponse(status_code=503, content={"success": False, "message": "Database unavailable", "errors": {}})
    return JSONResponse(status_code=500, content={"success": False, "message": "An unexpected error occurred", "errors": {}})
