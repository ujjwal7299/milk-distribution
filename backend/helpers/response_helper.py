def success(message: str, data=None):
    return {"success": True, "message": message, "data": data}


def error(message: str, errors: dict | None = None):
    return {"success": False, "message": message, "errors": errors or {}}
