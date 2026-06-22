from typing import Dict, List

from services.yolo_service import YOLOService


class DefectDetectionService:
    def __init__(
        self,
        model_path: str = "runs/detect/train/weights/best.pt"
    ):
        """
        Service for product defect detection.

        Uses:
        - YOLOv8 model
        """

        self.yolo_service = YOLOService(model_path)

    def detect_defects(
        self,
        image_path: str
    ) -> Dict:
        """
        Detect product defects on image.

        Args:
            image_path: path to image

        Returns:
            Detection results
        """

        result = self.yolo_service.detect_defects(
            image_path
        )

        return result

    def classify_defect_severity(
        self,
        total_defects: int
    ) -> str:
        """
        Estimate severity level.
        """

        if total_defects == 0:
            return "none"

        if total_defects <= 2:
            return "low"

        if total_defects <= 5:
            return "medium"

        return "high"

    def generate_defect_summary(
        self,
        defect_types: List[str]
    ) -> str:
        """
        Generate AI summary for moderator.
        """

        if not defect_types:
            return (
                "No visible defects detected."
            )

        unique_defects = ", ".join(
            list(set(defect_types))
        )

        return (
            f"Detected possible defects: "
            f"{unique_defects}."
        )

    def detect_and_visualize(
        self,
        image_path: str
    ) -> Dict:
        """
        Full defect analysis pipeline.

        Includes:
        - detection
        - severity estimation
        - visualization
        - AI summary
        """

        detection_result = (
            self.yolo_service.detect_defects(
                image_path
            )
        )

        result_image = (
            self.yolo_service.draw_boxes(
                image_path
            )
        )

        severity = (
            self.classify_defect_severity(
                detection_result["total_defects"]
            )
        )

        summary = (
            self.generate_defect_summary(
                detection_result["defect_types"]
            )
        )

        return {
            "has_defects": (
                detection_result["has_defects"]
            ),

            "total_defects": (
                detection_result["total_defects"]
            ),

            "defect_types": (
                detection_result["defect_types"]
            ),

            "detections": (
                detection_result["detections"]
            ),

            "severity": severity,

            "summary": summary,

            "result_image": result_image
        }

    def analyze_review_image(
        self,
        review_image_path: str
    ) -> Dict:
        """
        Analyze customer review image.

        Used during:
        - review moderation
        - complaint validation
        - damage verification
        """

        result = self.detect_and_visualize(
            review_image_path
        )

        recommendation = (
            self.generate_recommendation(result)
        )

        result["recommendation"] = recommendation

        return result

    def generate_recommendation(
        self,
        result: Dict
    ) -> str:
        """
        Generate moderation recommendation.
        """

        if not result["has_defects"]:
            return (
                "No visible product damage detected."
            )

        severity = result["severity"]

        if severity == "high":
            return (
                "High probability of serious "
                "product damage. "
                "Manual review recommended."
            )

        if severity == "medium":
            return (
                "Moderate product damage detected."
            )

        return (
            "Minor defects detected."
        )