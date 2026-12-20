from fastapi import APIRouter, Request, Response, Depends
from fastapi.responses import JSONResponse
from config.settings import get_settings
from exceptions.api_exception import ApiException
from helpers.response_helper import success
from services.auth_service import AuthService
from validators.auth_validator import LoginRequest, RegisterRequest

router = APIRouter(prefix="/auth", tags=["Authentication"])


def set_auth_cookie(response: Response, token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        key="auth_token",
        value=token,
        max_age=settings.jwt_ttl,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        path="/",
    )


@router.post("/register", status_code=201)
async def register(request: RegisterRequest, response: Response):
    supplier, token = await AuthService().register({
        "full_name": request.full_name,
        "business_name": request.business_name,
        "mobile": request.mobile_number,
        "email": str(request.email).lower(),
        "password": request.password,
        "address": request.address,
        "city": request.city,
        "state": request.state,
    })
    set_auth_cookie(response, token)
    return success("Supplier registered successfully", supplier)


@router.post("/login")
async def login(request: LoginRequest, response: Response):
    supplier, token = await AuthService().login(str(request.email).lower(), request.password)
    set_auth_cookie(response, token)
    return success("Login successful", supplier)


@router.post("/logout")
async def logout(response: Response):
    settings = get_settings()
    response.delete_cookie("auth_token", path="/", secure=settings.cookie_secure, samesite=settings.cookie_samesite)
    return success("Logout successful", None)
