import re
from typing import Dict, List, Optional

from services.clip_service import CLIPService

# ---------------------------------------------------------------------------
# Optional pymorphy3 for Ukrainian morphological lemmatisation.
# If not installed the service falls back to simple lowercase matching —
# everything still works, keyword recall is just lower.
# Install: pip install pymorphy3 pymorphy3-dicts-uk
# ---------------------------------------------------------------------------
try:
    import pymorphy3 as _pymorphy3
    _morph = _pymorphy3.MorphAnalyzer(lang='uk')
    _PYMORPHY_AVAILABLE = True
except Exception:
    _morph = None
    _PYMORPHY_AVAILABLE = False


def _lemmatize(text: str) -> str:
    """
    Return a single string of space-joined lemmas (base / normal forms).

    Example:  "жахлива підробка"  →  "жахливий підробка"
              "не та кавоварка"   →  "не той кавоварка"

    When pymorphy3 is unavailable, returns the original lowercase text so
    keyword matching still works (with lower recall).
    """
    if not _PYMORPHY_AVAILABLE:
        return text.lower()

    tokens = re.findall(r'[а-яёіїєґa-z]+', text.lower())
    return ' '.join(_morph.parse(t)[0].normal_form for t in tokens if t)


class TextAnalysisService:
    def __init__(self, clip_service: Optional[CLIPService] = None):
        self.clip_service = clip_service or CLIPService()

        # ---------------------------------------------------------------------------
        # Keywords are stored as LEMMAS (base/normal forms) because the input text
        # is lemmatised before matching.  This lets "жахлива" match "жахливий",
        # "відсутні" match "відсутній", "прийшли" match "прийти", etc.
        # ---------------------------------------------------------------------------
        self.problem_keywords = {
            "wrong_product": [
                "wrong product",
                "not what i ordered",
                "не той товар",
                "інший товар",
                "прислати не те",
                "зовсім не той",
            ],
            "damaged_product": [
                "broken", "cracked", "damaged", "scratch",
                "тріснутий", "пошкоджений", "подряпина",
                "зламаний", "тріщина", "вм'ятина",
                "розбитий", "осколок", "розбити",
            ],
            "low_quality": [
                "bad quality", "cheap", "poor quality",
                "низький якість",
                "дешевий",
                "жахливий",
                "поганий",
                "неякісний",
            ],
            "counterfeit": [
                "підробка",
                "аналог",
                "без логотип",
                "китайський аналог",
                "явний підробка",
            ],
            "missing_parts": [
                "missing", "incomplete", "missing accessory",
                "не вистачати",
                "відсутній",
                "неповний комплект",
                "немати",
            ],
            "wrong_color": [
                "wrong color", "different color",
                "інший колір",
                "не той колір",
                "колір не збігатися",
                "колір не співпадати",
                "невірний колір",
            ],
        }

        # Sentiment keywords — also stored as lemmas
        self.positive_keywords = [
            "good", "excellent", "perfect", "great", "awesome",
            "якісний", "чудовий", "відмінний", "хороший",
        ]

        self.negative_keywords = [
            "bad", "terrible", "broken", "awful", "damaged",
            "поганий", "жахливий", "пошкоджений", "зламаний",
            "підробка", "обманути", "розчарування",
        ]

    # ── CLIP text similarity ──────────────────────────────────────────────────

    def compare_review_with_description(
        self,
        review_text: str,
        product_description: str,
    ) -> Dict:
        return self.clip_service.compare_texts(review_text, product_description)

    # ── Sentiment ─────────────────────────────────────────────────────────────

    def detect_sentiment(self, text: str) -> Dict:
        lem = _lemmatize(text)
        pos = sum(1 for kw in self.positive_keywords if kw in lem)
        neg = sum(1 for kw in self.negative_keywords if kw in lem)
        sentiment = "neutral"
        if pos > neg:
            sentiment = "positive"
        elif neg > pos:
            sentiment = "negative"
        return {"sentiment": sentiment, "positive_matches": pos, "negative_matches": neg}

    # ── Problem categories ────────────────────────────────────────────────────

    def detect_problem_categories(self, text: str) -> List[str]:
        lem = _lemmatize(text)
        detected = []
        for category, keywords in self.problem_keywords.items():
            if any(kw in lem for kw in keywords):
                detected.append(category)
        return detected

    # ── Risk level ────────────────────────────────────────────────────────────

    def calculate_risk_level(
        self,
        similarity: float,
        sentiment: str,
        categories: List[str],
    ) -> str:
        if similarity < 0.5 or sentiment == "negative" or len(categories) >= 2:
            return "high"
        if similarity < 0.75 or len(categories) == 1:
            return "medium"
        return "low"

    # ── Summary ───────────────────────────────────────────────────────────────

    def generate_summary(
        self,
        similarity: float,
        sentiment: str,
        categories: List[str],
    ) -> str:
        if sentiment == "positive":
            return "Review appears positive."
        if not categories:
            return "No major complaint categories detected."
        return f"Detected possible issues: {', '.join(categories)}."

    # ── Full pipeline ─────────────────────────────────────────────────────────

    def analyze_review_text(
        self,
        review_text: str,
        product_description: str,
    ) -> Dict:
        similarity_result = self.compare_review_with_description(
            review_text, product_description
        )
        sentiment_result   = self.detect_sentiment(review_text)
        categories         = self.detect_problem_categories(review_text)
        risk_level         = self.calculate_risk_level(
            similarity_result["similarity"],
            sentiment_result["sentiment"],
            categories,
        )
        summary = self.generate_summary(
            similarity_result["similarity"],
            sentiment_result["sentiment"],
            categories,
        )
        return {
            "text_similarity": similarity_result["similarity"],
            "is_matching":     similarity_result["is_similar"],
            "sentiment":       sentiment_result["sentiment"],
            "problem_categories": categories,
            "risk_level":      risk_level,
            "summary":         summary,
        }
