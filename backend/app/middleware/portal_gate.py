"""Optional portal access gate: require X-Portal-Token or Authorization when PORTAL_PASSWORD is set."""
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from ..config import PORTAL_PASSWORD


class PortalGateMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        if not PORTAL_PASSWORD:
            return await call_next(request)
        path = request.url.path
        if path == "/" or path == "/health" or path == "/ready" or path == "/api/ready" or path == "/docs" or path.startswith("/openapi") or path.startswith("/redoc"):
            return await call_next(request)
        token = request.headers.get("X-Portal-Token") or request.headers.get("Authorization")
        if token and token.startswith("Bearer "):
            token = token[7:]
        if token != PORTAL_PASSWORD:
            return JSONResponse(status_code=401, content={"detail": "Portal access required"})
        return await call_next(request)
