from fastapi import APIRouter, Depends

from config.database import get_database
from exceptions.api_exception import ApiException
from helpers.response_helper import success
from middleware.auth_middleware import get_authenticated_supplier
from repositories.settings_repository import SettingsRepository
from repositories.supplier_repository import SupplierRepository
from services.auth_service import AuthService
from validators.settings_validator import PriceHikeRequest, SupplierProfileUpdateRequest

router = APIRouter(prefix="/settings", tags=["Settings"])


def settings_repo() -> SettingsRepository:
    return SettingsRepository(get_database())


@router.get("")
async def get_settings(supplier: dict = Depends(get_authenticated_supplier)):
    data = await settings_repo().get_settings(supplier["_id"])
    return success("Settings retrieved successfully", {
        "supplier": AuthService.public_supplier(supplier),
        **data,
    })


@router.post("/price-hike")
async def hike_milk_price(request: PriceHikeRequest, supplier: dict = Depends(get_authenticated_supplier)):
    repo = settings_repo()
    overview = await repo.get_settings(supplier["_id"])
    matching = [
        c for c in overview["customer_previews"]
        if (request.status == "all" or c["status"] == "active")
        and (not request.milk_type or c["milk_type"] == request.milk_type)
    ]
    if not matching:
        raise ApiException(422, "No matching customers found for this price update")

    too_low = [
        c for c in matching
        if round(float(c["individual_milk_price"]) + request.amount, 2) <= 0
    ]
    if too_low:
        raise ApiException(
            422,
            f"New price must stay above ₹0.00/L (would drop too low for {too_low[0]['name']})",
            {"amount": "Decrease exceeds one or more customers' current milk price"},
        )

    result = await repo.apply_price_hike(
        supplier["_id"],
        request.amount,
        request.status,
        request.milk_type,
    )
    verb = "increased" if result["amount"] > 0 else "decreased"
    return success(
        f"Milk price {verb} by ₹{abs(result['amount']):.2f}/L for {result['updated_count']} customer(s)",
        {
            "supplier": AuthService.public_supplier(supplier),
            **result,
        },
    )


@router.put("/profile")
async def update_profile(request: SupplierProfileUpdateRequest, supplier: dict = Depends(get_authenticated_supplier)):
    suppliers = SupplierRepository(get_database())
    normalized_email = str(request.email).lower()

    existing_email = await suppliers.find_by_email(normalized_email)
    if existing_email and existing_email["_id"] != supplier["_id"]:
        raise ApiException(409, "An account with this email already exists", {"email": "Email is already registered"})

    existing_mobile = await suppliers.find_by_mobile(request.mobile_number)
    if existing_mobile and existing_mobile["_id"] != supplier["_id"]:
        raise ApiException(409, "An account with this mobile number already exists", {"mobile_number": "Mobile number is already registered"})

    updated = await suppliers.update_profile(supplier["_id"], {
        "full_name": request.full_name,
        "business_name": request.business_name,
        "mobile": request.mobile_number,
        "email": normalized_email,
        "address": request.address,
        "city": request.city,
        "state": request.state,
    })
    if not updated:
        raise ApiException(404, "Supplier account not found")

    return success("Supplier profile updated successfully", {
        "supplier": AuthService.public_supplier(updated),
    })
