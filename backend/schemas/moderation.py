from typing import Any, Literal, Optional

from pydantic import Field

from .common import CamelModel, now_iso

RiskLevel = Literal["low", "medium", "high"]


class AnalysisResult(CamelModel):
    """
    Output of RecommendationService.analyze_review() — the merged
    verdict from text/image/defect analysis, in the shape Moderation.tsx
    and ReviewDetail.tsx already render.
    """

    risk_level: RiskLevel
    ai_confidence: int  # 0-100
    issues: list[str] = Field(default_factory=list)
    recommendation: str
    reason_label: Optional[str] = None  # human-readable explanation of the risk logic

    # Raw outputs kept for debugging / the "Комплексний аналіз" detail
    # view. These dicts come straight from the underlying services and
    # keep their original snake_case keys (text_similarity, is_matching,
    # ...) since they aren't CamelModel instances.
    text_analysis: Optional[dict[str, Any]] = None
    image_analysis: Optional[dict[str, Any]] = None
    text_image_analysis: Optional[dict[str, Any]] = None  # review text vs review image
    defect_analysis: Optional[dict[str, Any]] = None
    result_image: Optional[str] = None

    analyzed_at: str = Field(default_factory=now_iso)


class ModerationQueueItem(CamelModel):
    id: str
    product: str
    author: str
    date: str
    risk_level: RiskLevel
    issues: list[str]
    ai_confidence: int
    recommendation: str
    reason_label: Optional[str] = None
    reason_label: Optional[str] = None  # human-readable explanation of the risk logic


class ModerationQueueResponse(CamelModel):
    items: list[ModerationQueueItem]
    total: int


class ModerationStats(CamelModel):
    high_risk: int
    medium_risk: int
    low_risk: int
    processed_today: int


class ModerationActionResult(CamelModel):
    id: str
    status: str
    action: str
