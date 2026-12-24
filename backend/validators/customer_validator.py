from pydantic import BaseModel, Field, field_validator
from typing import Literal
import re


class CustomerRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    mobile_number: str
    address: str = ""
    milk_type: str = "Cow"
    default_quantity: float = Field(gt=0, le=100)
    individual_milk_price: float = Field(gt=0)
    opening_balance: float = Field(default=0, ge=0)
    delivery_schedule: Literal["daily", "morning", "evening", "custom"] = "daily"
    status: Literal["active", "inactive"] = "active"
    notes: str = ""

    @field_validator("name", "address", "notes")
    @classmethod
    def trim_strings(cls, value: str) -> str:
        return value.strip()

    @field_validator("mobile_number")
    @classmethod
    def normalize_mobile(cls, value: str) -> str:
        mobile = re.sub(r"[^0-9+]", "", value.strip())
        if not re.fullmatch(r"[0-9+]{7,15}", mobile):
            raise ValueError("A valid mobile number is required")
        return mobile
