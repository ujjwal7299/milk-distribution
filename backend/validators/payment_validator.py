from datetime import date
from typing import Literal
from pydantic import BaseModel, Field, field_validator


class PaymentRequest(BaseModel):
    customer_id: str = Field(min_length=1)
    amount: float = Field(gt=0)
    payment_date: date
    payment_method: Literal["cash", "upi", "bank_transfer"]
    transaction_reference: str = ""

    @field_validator("transaction_reference")
    @classmethod
    def trim_reference(cls, value: str) -> str:
        return value.strip()


class PaymentIdRequest(BaseModel):
    payment_id: str = Field(min_length=1)
