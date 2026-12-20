from typing import Literal
from pydantic import BaseModel, EmailStr, Field, field_validator

from validators.auth_validator import normalize_mobile_number


class PriceHikeRequest(BaseModel):
    amount: float = Field(ge=-1000, le=1000)
    status: Literal["all", "active"] = "all"
    milk_type: str = ""

    @field_validator("amount")
    @classmethod
    def non_zero_amount(cls, value: float) -> float:
        rounded = round(float(value), 2)
        if rounded == 0:
            raise ValueError("Price adjustment cannot be zero")
        return rounded

    @field_validator("milk_type")
    @classmethod
    def trim_milk_type(cls, value: str) -> str:
        return value.strip()


class SupplierProfileUpdateRequest(BaseModel):
    full_name: str = Field(min_length=1, max_length=100)
    business_name: str = Field(default="", max_length=120)
    mobile_number: str
    email: EmailStr
    address: str = Field(default="", max_length=250)
    city: str = Field(default="", max_length=100)
    state: str = Field(default="", max_length=100)

    @field_validator("full_name", "business_name", "address", "city", "state")
    @classmethod
    def trim_strings(cls, value: str) -> str:
        return value.strip()

    @field_validator("mobile_number")
    @classmethod
    def normalize_mobile(cls, value: str) -> str:
        return normalize_mobile_number(value)
