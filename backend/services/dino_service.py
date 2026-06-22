import torch
import torch.nn.functional as F
from PIL import Image
from typing import Dict
import timm


class DINOService:
    def __init__(
        self,
        model_name: str = "vit_base_patch14_dinov2.lvd142m"
    ):
        """
        DINOv2 service for image similarity.

        Args:
            model_name: timm DINO model
        """

        self.device = (
            "cuda"
            if torch.cuda.is_available()
            else "cpu"
        )

        self.model = timm.create_model(
            model_name,
            pretrained=True,
            num_classes=0
        )

        self.model.eval()
        self.model.to(self.device)

        # Ask timm for the correct preprocessing config for this model.
        # vit_base_patch14_dinov2.lvd142m needs 518x518 (patch=14, 37*14=518),
        # not the generic 224x224 — letting timm resolve it avoids hardcoding
        # a size that differs across DINOv2 variants.
        data_config = timm.data.resolve_model_data_config(self.model)
        self.transform = timm.data.create_transform(**data_config, is_training=False)

    def load_image(self, image_path: str):
        """
        Load and preprocess image.
        """

        image = Image.open(image_path).convert("RGB")

        image = self.transform(image)

        image = image.unsqueeze(0)

        return image.to(self.device)

    def extract_features(self, image_path: str):
        """
        Extract image embeddings.
        """

        image = self.load_image(image_path)

        with torch.no_grad():
            features = self.model(image)

        features = F.normalize(
            features,
            p=2,
            dim=1
        )

        return features

    def compare_images(
        self,
        image1_path: str,
        image2_path: str
    ) -> Dict:
        """
        Compare two images using cosine similarity.
        """

        features1 = self.extract_features(image1_path)

        features2 = self.extract_features(image2_path)

        similarity = F.cosine_similarity(
            features1,
            features2
        ).item()

        similarity = float(similarity)

        return {
            "similarity": round(similarity, 4),
            "is_similar": similarity > 0.8
        }

    def calculate_difference_score(
        self,
        image1_path: str,
        image2_path: str
    ) -> Dict:
        """
        Calculate visual difference score.
        """

        result = self.compare_images(
            image1_path,
            image2_path
        )

        difference_score = 1 - result["similarity"]

        return {
            "similarity": result["similarity"],
            "difference_score": round(difference_score, 4),
            "is_matching": result["is_similar"]
        }

    def analyze_product_images(
        self,
        product_image_path: str,
        review_image_path: str
    ) -> Dict:
        """
        Full image analysis pipeline.

        Includes:
        - image similarity
        - difference score
        - risk estimation
        """

        comparison = self.calculate_difference_score(
            product_image_path,
            review_image_path
        )

        similarity = comparison["similarity"]

        risk_level = "low"

        if similarity < 0.5:
            risk_level = "high"

        elif similarity < 0.75:
            risk_level = "medium"

        return {
            "image_similarity": similarity,
            "difference_score": comparison["difference_score"],
            "risk_level": risk_level,
            "is_matching": comparison["is_matching"]
        }