from pydantic import BaseModel, Field


class DistributeRequest(BaseModel):
    customer_id: str = Field(min_length=1)


class AdjustQuantityRequest(BaseModel):
    customer_id: str = Field(min_length=1)
    quantity: float = Field(gt=0, le=100)
