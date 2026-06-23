from typing import Dict

from services.clip_service import CLIPService
from services.dino_service import DINOService


class ImageSimilarityService:
    def __init__(
        self,
        clip_service: CLIPService = None,
        dino_service: DINOService = None
    ):
        """
        Combined image similarity service.

        Uses:
        - CLIP
        - DINOv2

        Args:
            clip_service: reuse an existing CLIPService instance.
            dino_service: reuse an existing DINOService instance.
                Both default to loading their own model when omitted,
                preserving the old standalone behavior.
        """

        self.clip_service = clip_service or CLIPService()
        self.dino_service = dino_service or DINOService()

    def compare_images(
        self,
        product_image_path: str,
        review_image_path: str
    ) -> Dict:
        """
        Compare two images using multiple models.

        Args:
            product_image_path: original product image
            review_image_path: customer review image

        Returns:
            Combined similarity results
        """

        # CLIP similarity
        clip_result = self.clip_service.compare_images(
            product_image_path,
            review_image_path
        )

        # DINO similarity
        dino_result = self.dino_service.compare_images(
            product_image_path,
            review_image_path
        )

        # Average similarity
        final_similarity = (
            clip_result["similarity"]
            + dino_result["similarity"]
        ) / 2

        final_similarity = round(final_similarity, 4)

        # Risk estimation
        risk_level = self.calculate_risk_level(
            final_similarity
        )

        # Final decision
        is_matching = final_similarity >= 0.60

        return {
            "clip_similarity": clip_result["similarity"],
            "dino_similarity": dino_result["similarity"],
            "final_similarity": final_similarity,
            "is_matching": is_matching,
            "risk_level": risk_level
        }

    def calculate_risk_level(
        self,
        similarity: float
    ) -> str:
        """
        Calculate risk level based on similarity.
        """

        if similarity < 0.4:
            return "high"

        if similarity < 0.60:
            return "medium"

        return "low"

    def generate_similarity_summary(
        self,
        similarity_result: Dict
    ) -> str:
        """
        Generate human-readable summary.
        """

        similarity = similarity_result["final_similarity"]

        if similarity > 0.9:
            return (
                "Images are almost identical."
            )

        if similarity > 0.75:
            return (
                "Images are visually similar."
            )

        if similarity > 0.5:
            return (
                "Images have partial similarity."
            )

        return (
            "Images are significantly different."
        )

    def analyze_product_match(
        self,
        product_image_path: str,
        review_image_path: str
    ) -> Dict:
        """
        Full image matching analysis.

        Includes:
        - model similarities
        - risk assessment
        - AI summary
        """

        result = self.compare_images(
            product_image_path,
            review_image_path
        )

        summary = self.generate_similarity_summary(
            result
        )

        result["summary"] = summary

        return result