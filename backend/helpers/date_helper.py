from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

try:
    BUSINESS_TZ = ZoneInfo("Asia/Kolkata")
except ZoneInfoNotFoundError:
    BUSINESS_TZ = timezone(timedelta(hours=5, minutes=30))


def today_business_date() -> date:
    return datetime.now(BUSINESS_TZ).date()


def date_as_datetime(value: date) -> datetime:
    return datetime.combine(value, time.min)


def parse_date(value: str | None) -> date:
    if not value:
        return today_business_date()
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise ValueError("Date must be YYYY-MM-DD") from exc
