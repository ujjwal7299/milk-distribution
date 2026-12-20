from pydantic import BaseModel, EmailStr, Field, field_validator
import re


def normalize_mobile_number(value: str) -> str:
    mobile = re.sub(r"[^0-9+]", "", value.strip())
    if not re.fullmatch(r"[0-9+]{7,15}", mobile):
        raise ValueError("A valid mobile number is required")
    return mobile


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=1, max_length=100)
    business_name: str = ""
    mobile_number: str
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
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


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
