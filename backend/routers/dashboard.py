from collections import Counter
from datetime import date as date_cls, timedelta

from fastapi import APIRouter, Depends

from deps import get_product_repo, get_review_repo
from schemas.dashboard import DashboardStats, ProblemType, WeeklyPoint
from storage import JSONRepository

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

_WEEKDAY_LABELS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"]


@router.get("/stats", response_model=DashboardStats)
def get_stats(
    product_repo: JSONRepository = Depends(get_product_repo),
    review_repo: JSONRepository = Depends(get_review_repo),
):
    reviews = review_repo.list()
    analyzed = [r for r in reviews if r.analysis is not None]

    return DashboardStats(
        total_products=len(product_repo.list()),
        mismatches=sum(1 for r in analyzed if r.analysis.risk_level in ("high", "medium")),
        verified=sum(1 for r in analyzed if r.analysis.risk_level == "low"),
        reviews_count=len(reviews),
    )


@router.get("/weekly", response_model=list[WeeklyPoint])
def get_weekly(review_repo: JSONRepository = Depends(get_review_repo)):
    today = date_cls.today()
    days = [today - timedelta(days=i) for i in range(6, -1, -1)]
    counts = {d.isoformat(): {"verified": 0, "rejected": 0, "pending": 0} for d in days}

    for r in review_repo.list():
        if r.date in counts and r.status in ("verified", "rejected", "pending"):
            counts[r.date][r.status] += 1

    return [
        WeeklyPoint(
            day=f"{d.day:02d}.{d.month:02d}",   # "16.06", "17.06" — unique, no repeats
            verified=counts[d.isoformat()]["verified"],
            rejected=counts[d.isoformat()]["rejected"],
            pending=counts[d.isoformat()]["pending"],
        )
        for d in days
    ]


@router.get("/problem-types", response_model=list[ProblemType])
def get_problem_types(review_repo: JSONRepository = Depends(get_review_repo)):
    tally: Counter = Counter()
    for r in review_repo.list():
        if r.analysis:
            tally.update(r.analysis.issues)

    total = sum(tally.values())
    if not total:
        return []

    return [
        ProblemType(name=name, value=round(count / total * 100))
        for name, count in tally.most_common()
    ]
