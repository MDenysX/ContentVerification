import torch
import clip
from PIL import Image
from typing import Dict


class CLIPService:
    def __init__(
        self,
        model_name: str = "ViT-B/32"
    ):
        """
        CLIP service for:
        - text similarity
        - image similarity
        - text-image similarity

        Args:
            model_name: CLIP model name
        """

        self.device = (
            "cuda"
            if torch.cuda.is_available()
            else "cpu"
        )

        self.model, self.preprocess = clip.load(
            model_name,
            device=self.device
        )

    def _normalize(self, features):
        """
        Normalize embeddings.
        """

        return features / features.norm(
            dim=-1,
            keepdim=True
        )

    def encode_text(self, text: str):
        """
        Convert text to embedding.
        """

        tokens = clip.tokenize([text], truncate=True).to(self.device)

        with torch.no_grad():
            features = self.model.encode_text(tokens)

        return self._normalize(features)

    def encode_image(self, image_path: str):
        """
        Convert image to embedding.
        """

        image = Image.open(image_path).convert("RGB")

        image_input = (
            self.preprocess(image)
            .unsqueeze(0)
            .to(self.device)
        )

        with torch.no_grad():
            features = self.model.encode_image(image_input)

        return self._normalize(features)

    def compare_texts(
        self,
        text1: str,
        text2: str
    ) -> Dict:
        """
        Compare two texts.
        """

        text1_features = self.encode_text(text1)

        text2_features = self.encode_text(text2)

        similarity = (
            text1_features @ text2_features.T
        ).item()

        return {
            "similarity": round(similarity, 4),
            "is_similar": similarity > 0.7
        }

    def compare_images(
        self,
        image1_path: str,
        image2_path: str
    ) -> Dict:
        """
        Compare two images.
        """

        image1_features = self.encode_image(image1_path)

        image2_features = self.encode_image(image2_path)

        similarity = (
            image1_features @ image2_features.T
        ).item()

        return {
            "similarity": round(similarity, 4),
            "is_similar": similarity > 0.8
        }

    def compare_text_image(
        self,
        text: str,
        image_path: str
    ) -> Dict:
        """
        Compare text and image.
        """

        text_features = self.encode_text(text)

        image_features = self.encode_image(image_path)

        similarity = (
            text_features @ image_features.T
        ).item()

        return {
            "similarity": round(similarity, 4),
            "is_matching": similarity > 0.55  # lowered from 0.65 — CLIP cross-modal is weaker for Ukrainian
        }

    def analyze_review(
        self,
        review_text: str,
        product_description: str,
        review_image_path: str,
        product_image_path: str
    ) -> Dict:
        """
        Full multimodal analysis using CLIP.

        Includes:
        - text similarity
        - image similarity
        - text-image similarity
        """

        text_result = self.compare_texts(
            review_text,
            product_description
        )

        image_result = self.compare_images(
            review_image_path,
            product_image_path
        )

        text_image_result = self.compare_text_image(
            review_text,
            review_image_path
        )

        risk_level = "low"

        if (
            text_result["similarity"] < 0.5
            or image_result["similarity"] < 0.5
        ):
            risk_level = "high"

        elif (
            text_result["similarity"] < 0.7
            or image_result["similarity"] < 0.7
        ):
            risk_level = "medium"

        return {
            "text_similarity": text_result,
            "image_similarity": image_result,
            "text_image_similarity": text_image_result,
            "risk_level": risk_level
        }