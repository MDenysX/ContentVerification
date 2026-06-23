from datetime import date as date_cls
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException

from deps import get_review_repo
from schemas.moderation import (
    ModerationActionResult,
    ModerationQueueItem,
    ModerationQueueResponse,
    ModerationStats,
)
from storage import JSONRepository

router = APIRouter(prefix="/moderation", tags=["moderation"])

Action = Literal["approve", "reject", "escalate", "skip"]
RiskLevel = Literal["low", "medium", "high"]

# Maps a moderator action to the resulting Review.status. "escalate" and
# "skip" intentionally leave status untouched — there's no dedicated
# "escalated" state on Review yet; add one if you need to track it
# beyond this action being logged.
_ACTION_STATUS = {
    "approve": "verified",
    "reject": "rejected",
}

_RISK_SORT_ORDER = {"high": 0, "medium": 1, "low": 2}


@router.get("/queue", response_model=ModerationQueueResponse)
def get_queue(
    risk_level: Optional[RiskLevel] = None,
    repo: JSONRepository = Depends(get_review_repo),
):
    reviews = [r for r in repo.list() if r.analysis is not None and r.status == "pending"]

    if risk_level:
        reviews = [r for r in reviews if r.analysis.risk_level == risk_level]

    reviews.sort(key=lambda r: _RISK_SORT_ORDER[r.analysis.risk_level])

    items = [
        ModerationQueueItem(
            id=r.id,
            product=r.product,
            author=r.author,
            date=r.date,
            risk_level=r.analysis.risk_level,
            issues=r.analysis.issues,
            ai_confidence=r.analysis.ai_confidence,
            recommendation=r.analysis.recommendation,
            reason_label=r.analysis.reason_label,
        )
        for r in reviews
    ]
    return ModerationQueueResponse(items=items, total=len(items))


@router.get("/stats", response_model=ModerationStats)
def get_stats(repo: JSONRepository = Depends(get_review_repo)):
    reviews = [r for r in repo.list() if r.analysis is not None]
    today = date_cls.today().isoformat()

    return ModerationStats(
        high_risk=sum(1 for r in reviews if r.status == "pending" and r.analysis.risk_level == "high"),
        medium_risk=sum(1 for r in reviews if r.status == "pending" and r.analysis.risk_level == "medium"),
        low_risk=sum(1 for r in reviews if r.status == "pending" and r.analysis.risk_level == "low"),
        processed_today=sum(
            1
            for r in reviews
            if r.status != "pending" and r.analysis.analyzed_at[:10] == today
        ),
    )


@router.post("/{review_id}/{action}", response_model=ModerationActionResult)
def take_action(
    review_id: str,
    action: Action,
    repo: JSONRepository = Depends(get_review_repo),
):
    review = repo.get(review_id)
    if not review:
        raise HTTPException(404, "Review not found")

    if action in _ACTION_STATUS:
        review.status = _ACTION_STATUS[action]
        repo.update(review.id, review)

    return ModerationActionResult(id=review.id, status=review.status, action=action)
