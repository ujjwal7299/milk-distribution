import asyncio
import json
import urllib.error
import urllib.request

from config.settings import get_settings
from exceptions.api_exception import ApiException


def _post_brevo_email(payload: dict, api_key: str) -> None:
    req = urllib.request.Request(
        "https://api.brevo.com/v3/smtp/email",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "accept": "application/json",
            "api-key": api_key,
            "content-type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            if resp.status >= 400:
                raise ApiException(503, "Unable to send reset email right now")
    except urllib.error.HTTPError as exc:
        raise ApiException(503, "Unable to send reset email right now") from exc
    except urllib.error.URLError as exc:
        raise ApiException(503, "Email service is temporarily unavailable") from exc


async def _send_brevo_email(
    to_email: str,
    to_name: str,
    subject: str,
    text_content: str,
    html_content: str,
    not_configured_message: str,
) -> None:
    settings = get_settings()
    if not settings.brevo_api_key or not settings.brevo_sender_email:
        raise ApiException(503, not_configured_message)

    payload = {
        "sender": {
            "name": settings.brevo_sender_name or "Milk Supplier",
            "email": settings.brevo_sender_email,
        },
        "to": [{"email": to_email, "name": to_name or to_email}],
        "subject": subject,
        "textContent": text_content,
        "htmlContent": html_content,
    }
    await asyncio.to_thread(_post_brevo_email, payload, settings.brevo_api_key)


async def send_password_reset_email(to_email: str, to_name: str, otp: str, ttl_minutes: int) -> None:
    await _send_brevo_email(
        to_email=to_email,
        to_name=to_name,
        subject="Your Milk Supplier Password Reset Code",
        text_content=(
            f"Hi {to_name or 'Supplier'},\n\n"
            f"Your password reset code is: {otp}\n"
            f"This code expires in {ttl_minutes} minutes.\n\n"
            "If you did not request this, you can safely ignore this email."
        ),
        html_content=(
            f"<p>Hi {to_name or 'Supplier'},</p>"
            "<p>Use this 6-digit code to reset your Milk Supplier password:</p>"
            f"<p style=\"font-size:24px;font-weight:700;letter-spacing:4px;color:#17694a;\">{otp}</p>"
            f"<p>This code expires in {ttl_minutes} minutes.</p>"
            "<p style=\"color:#607269;font-size:13px;\">If you did not request this, you can ignore this email.</p>"
        ),
        not_configured_message="Password reset email service is not configured",
    )


async def send_registration_otp_email(to_email: str, to_name: str, otp: str, ttl_minutes: int) -> None:
    await _send_brevo_email(
        to_email=to_email,
        to_name=to_name,
        subject="Verify Your Milk Supplier Email",
        text_content=(
            f"Hi {to_name or 'Supplier'},\n\n"
            f"Your email verification code is: {otp}\n"
            f"This code expires in {ttl_minutes} minutes.\n\n"
            "Enter this code to complete creating your Milk Supplier account."
        ),
        html_content=(
            f"<p>Hi {to_name or 'Supplier'},</p>"
            "<p>Use this 6-digit code to verify your email and create your Milk Supplier account:</p>"
            f"<p style=\"font-size:24px;font-weight:700;letter-spacing:4px;color:#17694a;\">{otp}</p>"
            f"<p>This code expires in {ttl_minutes} minutes.</p>"
            "<p style=\"color:#607269;font-size:13px;\">If you did not request this, you can ignore this email.</p>"
        ),
        not_configured_message="Email verification service is not configured",
    )
