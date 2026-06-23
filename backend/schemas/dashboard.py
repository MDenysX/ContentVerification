from .common import CamelModel


class DashboardStats(CamelModel):
    total_products: int
    mismatches: int
    verified: int
    reviews_count: int


class WeeklyPoint(CamelModel):
    day: str
    verified: int
    rejected: int
    pending: int


class ProblemType(CamelModel):
    name: str
    value: int  # percentage, 0-100
