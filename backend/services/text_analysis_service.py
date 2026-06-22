from typing import Dict, List

from services.clip_service import CLIPService


class TextAnalysisService:
    def __init__(self, clip_service: CLIPService = None):
        """
        Text analysis service.

        Uses:
        - CLIP text embeddings

        Args:
            clip_service: reuse an existing CLIPService instance instead
                of loading the model again. RecommendationService shares
                one CLIP instance across services for this reason; pass
                nothing to keep the old standalone behavior.
        """

        self.clip_service = clip_service or CLIPService()

        self.problem_keywords = {
            "wrong_product": [
                "wrong product",
                "different product",
                "not what i ordered",
                "не той товар",
                "інший товар",
                "прислали не те"
            ],

            "damaged_product": [
                "broken",
                "cracked",
                "damaged",
                "scratch",
                "тріснутий",
                "пошкоджений",
                "подряпина"
            ],

            "low_quality": [
                "bad quality",
                "cheap",
                "poor quality",
                "низька якість",
                "дешева якість"
            ],

            "missing_parts": [
                "missing",
                "incomplete",
                "missing accessory",
                "не вистачає",
                "неповний комплект"
            ],

            "wrong_color": [
                "wrong color",
                "different color",
                "color does not match",
                "колір не співпадає",
                "інший колір",
                "не той колір",
                "невірний колір"
            ]
        }

        self.positive_keywords = [
            "good",
            "excellent",
            "perfect",
            "great",
            "awesome",
            "якісний",
            "чудовий",
            "відмінний"
        ]

        self.negative_keywords = [
            "bad",
            "terrible",
            "broken",
            "awful",
            "damaged",
            "поганий",
            "жахливий",
            "пошкоджений"
        ]

    def compare_review_with_description(
        self,
        review_text: str,
        product_description: str
    ) -> Dict:
        """
        Compare review text with product description.
        """

        result = self.clip_service.compare_texts(
            review_text,
            product_description
        )

        return result

    def detect_sentiment(
        self,
        text: str
    ) -> Dict:
        """
        Simple sentiment analysis.
        """

        text_lower = text.lower()

        positive_count = sum(
            keyword in text_lower
            for keyword in self.positive_keywords
        )

        negative_count = sum(
            keyword in text_lower
            for keyword in self.negative_keywords
        )

        sentiment = "neutral"

        if positive_count > negative_count:
            sentiment = "positive"

        elif negative_count > positive_count:
            sentiment = "negative"

        return {
            "sentiment": sentiment,
            "positive_matches": positive_count,
            "negative_matches": negative_count
        }

    def detect_problem_categories(
        self,
        text: str
    ) -> List[str]:
        """
        Detect complaint categories.
        """

        text_lower = text.lower()

        detected_categories = []

        for category, keywords in (
            self.problem_keywords.items()
        ):

            if any(
                keyword in text_lower
                for keyword in keywords
            ):
                detected_categories.append(category)

        return detected_categories

    def calculate_risk_level(
        self,
        similarity: float,
        sentiment: str,
        categories: List[str]
    ) -> str:
        """
        Estimate review risk level.
        """

        if (
            similarity < 0.5
            or sentiment == "negative"
            or len(categories) >= 2
        ):
            return "high"

        if (
            similarity < 0.75
            or len(categories) == 1
        ):
            return "medium"

        return "low"

    def generate_summary(
        self,
        similarity: float,
        sentiment: str,
        categories: List[str]
    ) -> str:
        """
        Generate AI text summary.
        """

        if sentiment == "positive":
            return (
                "Review appears positive."
            )

        if not categories:
            return (
                "No major complaint categories detected."
            )

        category_text = ", ".join(categories)

        return (
            f"Detected possible issues: "
            f"{category_text}."
        )

    def analyze_review_text(
        self,
        review_text: str,
        product_description: str
    ) -> Dict:
        """
        Full text analysis pipeline.

        Includes:
        - text similarity
        - sentiment analysis
        - complaint classification
        - risk estimation
        """

        similarity_result = (
            self.compare_review_with_description(
                review_text,
                product_description
            )
        )

        sentiment_result = (
            self.detect_sentiment(
                review_text
            )
        )

        categories = (
            self.detect_problem_categories(
                review_text
            )
        )

        risk_level = (
            self.calculate_risk_level(
                similarity_result["similarity"],
                sentiment_result["sentiment"],
                categories
            )
        )

        summary = self.generate_summary(
            similarity_result["similarity"],
            sentiment_result["sentiment"],
            categories
        )

        return {
            "text_similarity": (
                similarity_result["similarity"]
            ),

            "is_matching": (
                similarity_result["is_similar"]
            ),

            "sentiment": (
                sentiment_result["sentiment"]
            ),

            "problem_categories": categories,

            "risk_level": risk_level,

            "summary": summary
        }