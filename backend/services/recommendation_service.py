import logging
from typing import Optional

from config import settings
from schemas.moderation import AnalysisResult
from schemas.product import Product
from schemas.review import Review
from schemas.common import now_iso
from utils.images import local_image_path

from services.clip_service import CLIPService
from services.dino_service import DINOService
from services.text_analysis_service import TextAnalysisService
from services.image_similarity_service import ImageSimilarityService
from services.defect_detection_service import DefectDetectionService

log = logging.getLogger(__name__)

_TEXT_ISSUE_LABELS = {
    "wrong_product":  "Не той товар",
    "damaged_product": "Товар пошкоджений",
    "low_quality":    "Якість не відповідає опису",
    "missing_parts":  "Відсутні комплектуючі",
    "wrong_color":    "Колір не співпадає",
}

_DEFECT_LABELS = {
    "crack":          "Тріщина на товарі",
    "scratch":        "Подряпина на корпусі",
    "dent":           "Вм'ятина на товарі",
    "stain":          "Пляма на товарі",
    "deformation":    "Деформація товару",
    "discoloration":  "Інший колір",
    "missing_part":   "Відсутні комплектуючі",
    "broken_package": "Дефекти упаковки",
    "damage":         "Товар пошкоджений",
}

_IMAGE_MISMATCH_LABEL = "Зображення не відповідає товару"

_RECOMMENDATION_BY_RISK = {
    "high":   "Відхилити відгук",
    "medium": "Потребує додаткової перевірки",
    "low":    "Можливо верифікувати",
}

# Human-readable explanation of WHY a certain risk was assigned.
# Shown alongside the recommendation so the moderator understands the reasoning.
_REASON_LABELS = {
    "contradiction":       "Текст суперечить зображенням — можлива брехня клієнта",
    "confirmed_complaint": "Текст і зображення підтверджують проблему — скарга обґрунтована",
    "text_only":           "Проблеми виявлено лише в тексті — зображення не підтверджує",
    "image_mismatch":      "Зображення не збігається з еталоном",
    "defect_found":        "Виявлено дефекти на фото",
    "all_clear":           "Текст і зображення відповідають еталону",
    "no_signals":          "Недостатньо даних для аналізу",
}

_RISK_ORDER    = {"low": 0, "medium": 1, "high": 2}
_SEVERITY_TO_RISK = {"none": "low", "low": "low", "medium": "medium", "high": "high"}


class RecommendationService:
    def __init__(
        self,
        yolo_model_path: Optional[str] = None,
        clip_model_name: Optional[str] = None,
        dino_model_name: Optional[str] = None,
    ):
        self.clip_service = CLIPService(model_name=clip_model_name or settings.clip_model_name)
        self.dino_service = DINOService(model_name=dino_model_name or settings.dino_model_name)
        self.text_service = TextAnalysisService(clip_service=self.clip_service)
        self.image_service = ImageSimilarityService(
            clip_service=self.clip_service,
            dino_service=self.dino_service,
        )

        # YOLO is optional — if model weights are missing we log a warning and
        # skip defect detection rather than making the whole service unavailable.
        model_path = yolo_model_path or settings.yolo_model_path
        try:
            self.defect_service: Optional[DefectDetectionService] = DefectDetectionService(
                model_path=model_path
            )
        except Exception as exc:
            log.warning(
                "DefectDetectionService could not be initialised (model path: %s): %s. "
                "Defect detection will be skipped.",
                model_path, exc,
            )
            self.defect_service = None

    def analyze_review(self, review: Review, product: Optional[Product]) -> AnalysisResult:
        """
        Run every available signal for a review and merge them into one verdict.
        Each sub-analysis is isolated: a failure in one does not abort the others.
        """
        errors: list[str] = []

        # ── Text analysis ─────────────────────────────────────────────
        text_result = None
        if product is not None:
            try:
                text_result = self.text_service.analyze_review_text(
                    review_text=review.text,
                    product_description=product.description,
                )
            except Exception as exc:
                log.error("Text analysis failed for review %s: %s", review.id, exc)
                errors.append("Текстовий аналіз недоступний")

        review_image_url  = review.images[0]  if review.images         else None
        product_image_url = product.images[0] if product and product.images else None

        # ── Image similarity (CLIP + DINOv2) ─────────────────────────
        image_result = None
        if review_image_url and product_image_url:
            try:
                with local_image_path(product_image_url, settings.uploads_dir) as p_path, \
                     local_image_path(review_image_url,  settings.uploads_dir) as r_path:
                    image_result = self.image_service.analyze_product_match(
                        product_image_path=p_path,
                        review_image_path=r_path,
                    )
            except Exception as exc:
                log.error("Image similarity failed for review %s: %s", review.id, exc)
                errors.append("Аналіз зображень недоступний")


        # ── Text × image cross-modal (review text vs review image) ──────────
        # Answers: "does what the reviewer WRITES match what they PHOTOGRAPH?"
        # Low similarity → the reviewer's text and photo contradict each other
        # (e.g. text: "red shoes", photo: black shoes) → strong signal of lying.
        text_image_result = None
        if review_image_url and text_result is not None:
            try:
                with local_image_path(review_image_url, settings.uploads_dir) as r_path:
                    text_image_result = self.clip_service.compare_text_image(
                        text=review.text,
                        image_path=r_path,
                    )
            except Exception as exc:
                log.error("Text-image analysis failed for review %s: %s", review.id, exc)
                errors.append("Крос-модальний аналіз недоступний")

        # ── Defect detection (YOLO) ───────────────────────────────────
        defect_result = None
        if review_image_url and self.defect_service is not None:
            try:
                with local_image_path(review_image_url, settings.uploads_dir) as r_path:
                    defect_result = self.defect_service.analyze_review_image(r_path)
            except Exception as exc:
                log.error("Defect detection failed for review %s: %s", review.id, exc)
                errors.append("Виявлення дефектів недоступне")

        # ── Merge ─────────────────────────────────────────────────────
        issues            = self._collect_issues(text_result, image_result, text_image_result, defect_result)
        risk, reason      = self._combine_risk(text_result, image_result, text_image_result, defect_result)
        confidence        = self._calculate_confidence(text_result, image_result, text_image_result, defect_result, reason)
        reason_label      = _REASON_LABELS.get(reason, reason)

        # Surface service errors as informational issues so the moderator
        # knows the result may be incomplete.
        issues.extend(errors)

        # Make the contradiction reason visible at the top of the issues list
        # so moderators immediately understand the AI's reasoning.
        if reason == "contradiction" and reason_label not in issues:
            issues.insert(0, reason_label)
        elif reason == "confirmed_complaint" and reason_label not in issues:
            issues.append(reason_label)

        return AnalysisResult(
            risk_level=risk,
            ai_confidence=confidence,
            issues=issues,
            recommendation=_RECOMMENDATION_BY_RISK[risk],
            text_analysis=text_result,
            image_analysis=image_result,
            text_image_analysis=text_image_result,
            defect_analysis=self._without_result_image(defect_result),
            result_image=defect_result.get("result_image") if defect_result else None,
            analyzed_at=now_iso(),
        )

    # ── Merging helpers ───────────────────────────────────────────────

    @staticmethod
    def _without_result_image(defect_result: Optional[dict]) -> Optional[dict]:
        if not defect_result:
            return None
        return {k: v for k, v in defect_result.items() if k != "result_image"}

    def _collect_issues(self, text_result, image_result, text_image_result, defect_result) -> list[str]:
        issues: list[str] = []
        if text_result:
            for cat in text_result["problem_categories"]:
                label = _TEXT_ISSUE_LABELS.get(cat, cat)
                if label not in issues:
                    issues.append(label)
        if image_result and not image_result["is_matching"]:
            if _IMAGE_MISMATCH_LABEL not in issues:
                issues.append(_IMAGE_MISMATCH_LABEL)
        # If what the reviewer says doesn't match what they photograph,
        # flag it explicitly so the moderator sees the inconsistency.
        if text_image_result and not text_image_result["is_matching"]:
            label = "Текст відгуку не відповідає фото відгуку"
            if label not in issues:
                issues.append(label)
        if defect_result and defect_result["has_defects"]:
            for dt in defect_result["defect_types"]:
                label = _DEFECT_LABELS.get(dt, f"Дефект: {dt}")
                if label not in issues:
                    issues.append(label)
        return issues

    def _combine_risk(
        self,
        text_result,
        image_result,
        text_image_result,
        defect_result,
    ) -> tuple[str, str]:
        text_risk   = text_result["risk_level"]   if text_result   else None
        image_risk  = image_result["risk_level"]  if image_result  else None
        defect_risk = _SEVERITY_TO_RISK[defect_result["severity"]] if defect_result else None

        # ── Determine base risk from text × image interaction ────────────
        if text_risk is not None and image_risk is not None:
            text_bad  = text_risk  in ("medium", "high")
            image_bad = image_risk in ("medium", "high")

            if text_bad and not image_bad:
                # Text claims problems; image says product matches reference.
                # The reviewer is likely lying → reject the review.
                # If the reviewer's own text also doesn't match their own photo
                # (text_image_result is low), that's an extra confirmation of the lie.
                base_risk = "high"
                reason    = "contradiction"

            elif text_bad and image_bad:
                # Both text and images signal a problem.
                # Sounds like a genuine complaint → send to manual moderation.
                base_risk = "medium"
                reason    = "confirmed_complaint"

            elif not text_bad and image_bad:
                # Image doesn't match but text is fine — suspicious.
                base_risk = "medium"
                reason    = "image_mismatch"

            else:
                # text_risk == low, image_risk == low → everything checks out.
                base_risk = "low"
                reason    = "all_clear"

        elif text_risk is not None:
            # No image comparison possible (no photo on one side).
            base_risk = text_risk if text_risk == "high" else "medium"
            reason    = "text_only"

        elif image_risk is not None:
            base_risk = image_risk
            reason    = "image_mismatch" if image_risk != "low" else "all_clear"

        else:
            return "low", "no_signals"

        # ── Physical defects found by YOLO raise risk by one level ───────
        if defect_risk in ("medium", "high") and base_risk != "high":
            base_risk = "medium" if base_risk == "low" else "high"
            reason = "defect_found" if reason == "all_clear" else reason

        return base_risk, reason

    def _calculate_confidence(
        self,
        text_result,
        image_result,
        text_image_result,
        defect_result,
        reason: str = "",
    ) -> int:
        scores: list[float] = []

        if text_result:
            scores.append(abs(text_result["text_similarity"] - 0.5) * 2)

        if image_result:
            img_score = abs(image_result["final_similarity"] - 0.5) * 2
            scores.append(img_score)

        # Cross-modal: how well does the review text describe the review photo?
        # A low score here (text says one thing, photo shows another) is itself
        # a strong signal — include it directly in confidence scoring.
        if text_image_result:
            scores.append(abs(text_image_result["similarity"] - 0.5) * 2)

        if defect_result and defect_result["detections"]:
            avg = sum(d["confidence"] for d in defect_result["detections"]) / len(
                defect_result["detections"]
            )
            scores.append(avg)

        if not scores:
            return 50

        base = round((sum(scores) / len(scores)) * 100)

        # A clear contradiction between text and image is a strong signal —
        # boost confidence because we are more certain the review is false.
        if reason == "contradiction" and text_result and image_result:
            text_sim       = text_result["text_similarity"]
            image_sim      = image_result["final_similarity"]
            # Large gap between text negativity and image similarity → higher boost
            gap = max(0.0, image_sim - (1 - text_sim))
            boost = round(gap * 30)
            # Extra boost if the reviewer's own text also contradicts their own photo
            if text_image_result and not text_image_result["is_matching"]:
                boost += 10
            base = min(99, base + boost)

        return base
