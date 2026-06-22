from ultralytics import YOLO
import cv2
import os
import uuid
from typing import List, Dict


class YOLOService:
    def __init__(
        self,
        model_path: str,
        confidence_threshold: float = 0.25
    ):
        """
        YOLOv8 service for defect detection.

        Args:
            model_path: path to trained YOLOv8 model
            confidence_threshold: minimum confidence score
        """

        self.model = YOLO(model_path)
        self.confidence_threshold = confidence_threshold

    def predict(self, image_path: str) -> List[Dict]:
        """
        Run object detection on image.

        Args:
            image_path: path to image

        Returns:
            List of detections
        """

        results = self.model.predict(
            source=image_path,
            conf=self.confidence_threshold,
            verbose=False
        )

        detections = []

        for result in results:

            boxes = result.boxes

            for box in boxes:

                x1, y1, x2, y2 = box.xyxy[0].tolist()

                confidence = float(box.conf[0])

                class_id = int(box.cls[0])

                class_name = self.model.names[class_id]

                detections.append({
                    "class_id": class_id,
                    "class_name": class_name,
                    "confidence": round(confidence, 4),
                    "bbox": {
                        "x1": int(x1),
                        "y1": int(y1),
                        "x2": int(x2),
                        "y2": int(y2)
                    }
                })

        return detections

    def detect_defects(self, image_path: str) -> Dict:
        """
        Full defect analysis.

        Args:
            image_path: path to image

        Returns:
            Detection summary
        """

        detections = self.predict(image_path)

        has_defects = len(detections) > 0

        defect_types = list(
            set([d["class_name"] for d in detections])
        )

        return {
            "has_defects": has_defects,
            "total_defects": len(detections),
            "defect_types": defect_types,
            "detections": detections
        }

    def draw_boxes(
        self,
        image_path: str,
        output_dir: str = ""
    ) -> str:
        """
        Draw bounding boxes on image.

        Args:
            image_path: path to source image
            output_dir: absolute folder for output image. Defaults to
                        <backend_root>/uploads/results so it always lands
                        in the right place regardless of the working directory.

        Returns:
            Path to saved image
        """

        if not output_dir:
            # Use an absolute path based on this file's location so the
            # result is always written to backend/uploads/results/ even
            # when uvicorn is launched from a different working directory.
            import pathlib
            output_dir = str(
                pathlib.Path(__file__).resolve().parent.parent
                / "uploads" / "results"
            )

        os.makedirs(output_dir, exist_ok=True)

        image = cv2.imread(image_path)

        detections = self.predict(image_path)

        for detection in detections:

            bbox = detection["bbox"]

            x1 = bbox["x1"]
            y1 = bbox["y1"]
            x2 = bbox["x2"]
            y2 = bbox["y2"]

            label = (
                f'{detection["class_name"]} '
                f'{detection["confidence"]:.2f}'
            )

            cv2.rectangle(
                image,
                (x1, y1),
                (x2, y2),
                (0, 0, 255),
                2
            )

            cv2.putText(
                image,
                label,
                (x1, y1 - 10),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.5,
                (0, 0, 255),
                2
            )

        filename = f"{uuid.uuid4()}.jpg"

        output_path = os.path.join(output_dir, filename)

        cv2.imwrite(output_path, image)

        return output_path

    def analyze_image(self, image_path: str) -> Dict:
        """
        Full pipeline:
        - detect defects
        - draw boxes
        - return summary

        Args:
            image_path: path to image

        Returns:
            Full analysis result
        """

        analysis = self.detect_defects(image_path)

        result_image = self.draw_boxes(image_path)

        analysis["result_image"] = result_image

        return analysis