import re
from pydantic import BaseModel, EmailStr, Field, field_validator


class SubmitUtrRequest(BaseModel):
    email: EmailStr
    utr_number: str = Field(min_length=8, max_length=32)
    months: int = Field(default=1, ge=1, le=24)

    @field_validator("utr_number")
    @classmethod
    def validate_utr(cls, value: str) -> str:
        cleaned = re.sub(r"\s+", "", value.strip().upper())
        if not re.fullmatch(r"[A-Z0-9]{8,32}", cleaned):
            raise ValueError("Enter a valid UTR / transaction reference number (8-32 letters/digits)")
        return cleaned


class RejectRechargeRequest(BaseModel):
    reason: str = Field(default="", max_length=200)

    @field_validator("reason")
    @classmethod
    def trim_reason(cls, value: str) -> str:
        return value.strip()


class ManualActivateRequest(BaseModel):
    days: int | None = Field(default=None, ge=1, le=3650)
