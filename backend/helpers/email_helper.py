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


async def send_admin_utr_notification_email(
    admin_email: str,
    supplier_name: str,
    supplier_email: str,
    mobile: str,
    amount: int,
    utr_number: str,
    months: int = 1,
    plan_days: int = 30,
) -> None:
    await _send_brevo_email(
        to_email=admin_email,
        to_name="PureDairy Admin",
        subject=f"New ₹{amount} Recharge UTR Submitted ({months} mo / {plan_days}d) — {supplier_name or supplier_email}",
        text_content=(
            f"A supplier submitted a ₹{amount} UPI recharge for approval:\n\n"
            f"Supplier: {supplier_name}\n"
            f"Email: {supplier_email}\n"
            f"Mobile: {mobile}\n"
            f"Plan Duration: {months} month(s) ({plan_days} days)\n"
            f"Amount: ₹{amount}\n"
            f"UTR Number: {utr_number}\n\n"
            "Open the PureDairy Admin Console to verify and approve."
        ),
        html_content=(
            f"<p>A supplier submitted a <strong>₹{amount}</strong> UPI recharge for approval:</p>"
            "<ul>"
            f"<li><strong>Supplier:</strong> {supplier_name}</li>"
            f"<li><strong>Email:</strong> {supplier_email}</li>"
            f"<li><strong>Mobile:</strong> {mobile}</li>"
            f"<li><strong>Duration:</strong> {months} month(s) ({plan_days} days)</li>"
            f"<li><strong>Amount:</strong> ₹{amount}</li>"
            f"<li><strong>UTR Number:</strong> <code>{utr_number}</code></li>"
            "</ul>"
            "<p>Open the PureDairy Admin Console to verify and approve.</p>"
        ),
        not_configured_message="Notification email service is not configured",
    )


async def send_expiry_reminder_email(
    to_email: str,
    to_name: str,
    is_expired: bool,
    expires_at_str: str,
    amount: int,
) -> None:
    subject = (
        "Your PureDairy Subscription Has Expired"
        if is_expired
        else "Reminder: Your PureDairy Plan Expires Tomorrow"
    )
    status_line = (
        f"Your PureDairy subscription expired on {expires_at_str}."
        if is_expired
        else f"Your PureDairy subscription will expire tomorrow ({expires_at_str})."
    )
    await _send_brevo_email(
        to_email=to_email,
        to_name=to_name,
        subject=subject,
        text_content=(
            f"Hi {to_name or 'Supplier'},\n\n"
            f"{status_line}\n"
            f"Please recharge (starting at ₹{amount}) in PureDairy to continue uninterrupted access. "
            "All your customer records and balances are safely preserved."
        ),
        html_content=(
            f"<p>Hi {to_name or 'Supplier'},</p>"
            f"<p><strong>{status_line}</strong></p>"
            f"<p>Please recharge (starting at ₹{amount}) in PureDairy to continue uninterrupted access. "
            "All your customer records and balances are safely preserved.</p>"
        ),
        not_configured_message="Notification email service is not configured",
    )


async def send_subscription_activated_email(
    to_email: str,
    to_name: str,
    amount: int,
    expires_at_str: str,
) -> None:
    await _send_brevo_email(
        to_email=to_email,
        to_name=to_name,
        subject="Your PureDairy Subscription is Active!",
        text_content=(
            f"Hi {to_name or 'Supplier'},\n\n"
            f"Your ₹{amount} PureDairy payment has been approved.\n"
            f"Your account is active until {expires_at_str}.\n\n"
            "You can now sign in and manage your dairy operations."
        ),
        html_content=(
            f"<p>Hi {to_name or 'Supplier'},</p>"
            f"<p>Your <strong>₹{amount}</strong> PureDairy payment has been approved.</p>"
            f"<p>Your account is active until <strong>{expires_at_str}</strong>.</p>"
            "<p>You can now sign in and manage your dairy operations.</p>"
        ),
        not_configured_message="Notification email service is not configured",
    )
