from fastapi import HTTPException


class ApiException(HTTPException):
    def __init__(self, status_code: int, message: str, errors: dict | None = None):
        super().__init__(status_code=status_code, detail={"message": message, "errors": errors or {}})
