"""Simple email OTP authentication routes for STELLARIS."""

from typing import Optional
from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Response
from sqlalchemy.orm import Session

from backend.config import get_settings
from backend.database import get_db
from backend.schemas import AuthEmailRequest, AuthVerifyRequest
from backend.services.auth_service import (
    get_auth_provider_mode,
    request_email_otp,
    revoke_session_token,
    validate_session_token,
    verify_email_otp,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

SESSION_COOKIE = "stellaris_session"


def _extract_token(authorization: Optional[str], cookie_token: Optional[str]) -> Optional[str]:
    if authorization and authorization.lower().startswith("bearer "):
        return authorization[7:].strip()
    return cookie_token


@router.get("/config")
def auth_config():
    return {"provider_mode": get_auth_provider_mode()}


@router.post("/request-otp")
async def send_otp(payload: AuthEmailRequest, db: Session = Depends(get_db)):
    """Validate email and send a one-time verification code."""
    try:
        return await request_email_otp(db, payload.email)
    except ValueError as exc:
        raise HTTPException(status_code=429 if "wait" in str(exc).lower() else 400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/verify-otp")
async def verify_otp(payload: AuthVerifyRequest, response: Response, db: Session = Depends(get_db)):
    """Verify the email OTP code and set an authenticated session."""
    try:
        result = await verify_email_otp(db, payload.email, payload.code)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    cfg = get_settings()
    response.set_cookie(
        key=SESSION_COOKIE,
        value=result["token"],
        max_age=cfg.stellaris_session_days * 86400,
        httponly=True,
        samesite="lax",
    )
    return result


@router.get("/me")
def get_current_user(
    authorization: Optional[str] = Header(default=None),
    stellaris_session: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    """Return the active authenticated user session, or 401 if unauthenticated."""
    token = _extract_token(authorization, stellaris_session)
    user = validate_session_token(db, token)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated.")
    return {"authenticated": True, "user": user}


@router.post("/logout")
def logout_user(
    response: Response,
    authorization: Optional[str] = Header(default=None),
    stellaris_session: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    token = _extract_token(authorization, stellaris_session)
    revoke_session_token(db, token)
    response.delete_cookie(key=SESSION_COOKIE)
    return {"status": "signed_out"}
