from pydantic import BaseModel, EmailStr, Field, field_validator
import re


def normalize_mobile_number(value: str) -> str:
    mobile = re.sub(r"[^0-9+]", "", value.strip())
    if not re.fullmatch(r"[0-9+]{7,15}", mobile):
        raise ValueError("A valid mobile number is required")
    return mobile


def validate_six_digit_otp(value: str, label: str = "Verification code") -> str:
    code = value.strip()
    if not re.fullmatch(r"[0-9]{6}", code):
        raise ValueError(f"{label} must be a 6-digit number")
    return code


class SendRegistrationOtpRequest(BaseModel):
    email: EmailStr
    mobile_number: str
    full_name: str = ""

    @field_validator("full_name")
    @classmethod
    def trim_name(cls, value: str) -> str:
        return value.strip()

    @field_validator("mobile_number")
    @classmethod
    def normalize_mobile(cls, value: str) -> str:
        return normalize_mobile_number(value)


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=1, max_length=100)
    business_name: str = ""
    mobile_number: str
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    otp: str = Field(min_length=6, max_length=6)
    address: str = ""
    city: str = ""
    state: str = ""

    @field_validator("full_name", "business_name", "address", "city", "state")
    @classmethod
    def trim_strings(cls, value: str) -> str:
        return value.strip()

    @field_validator("mobile_number")
    @classmethod
    def normalize_mobile(cls, value: str) -> str:
        return normalize_mobile_number(value)

    @field_validator("otp")
    @classmethod
    def validate_otp(cls, value: str) -> str:
        return validate_six_digit_otp(value, "Verification code")


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    otp: str = Field(min_length=6, max_length=6)
    new_password: str = Field(min_length=8, max_length=72)

    @field_validator("otp")
    @classmethod
    def validate_otp(cls, value: str) -> str:
        code = value.strip()
        if not re.fullmatch(r"[0-9]{6}", code):
            raise ValueError("Reset code must be a 6-digit number")
        return code
