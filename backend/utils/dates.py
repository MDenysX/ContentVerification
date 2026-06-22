def to_iso_date(value: str) -> str:
    """
    Normalize a date string to YYYY-MM-DD.
    
    """
    value = value.strip()
    if "." in value:
        day, month, year = value.split(".")
        return f"{year}-{month}-{day}"
    return value
