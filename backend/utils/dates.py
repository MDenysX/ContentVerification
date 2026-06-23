def to_iso_date(value: str) -> str:
    """
    Normalize a date string to YYYY-MM-DD.

    Accepts DD.MM.YYYY (used throughout the UI and the ReviewUpload
    JSON import format — see toISODate() in ReviewUpload.tsx) or an
    already-ISO YYYY-MM-DD string.
    """
    value = value.strip()
    if "." in value:
        day, month, year = value.split(".")
        return f"{year}-{month}-{day}"
    return value
