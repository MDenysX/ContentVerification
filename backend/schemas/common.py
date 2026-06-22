"""
Shared base model for anything returned to the frontend.

Fields are written in normal Python snake_case but serialize as
camelCase (risk_level -> riskLevel, ai_confidence -> aiConfidence) so
the JSON coming out of FastAPI matches the shapes already used in the
TSX mock data (Moderation.tsx, Dashboard.tsx, ...) with no transform
layer needed in React.

Internal storage (JSONRepository) is unaffected: model_dump() without
by_alias=True still uses the snake_case field names, which is what
gets written to the .json files and read back.
"""

from datetime import datetime, timezone

from pydantic import BaseModel, ConfigDict


def to_camel(snake_str: str) -> str:
    head, *tail = snake_str.split("_")
    return head + "".join(part.title() for part in tail)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class CamelModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
    )
