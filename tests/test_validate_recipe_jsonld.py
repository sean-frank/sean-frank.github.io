"""Unit tests for the recipe JSON-LD validator."""

from __future__ import annotations

from pathlib import Path

from scripts.validate_recipe_jsonld import check_html, check_source


def test_source_rejects_clock_durations(tmp_path: Path) -> None:
    path = tmp_path / "bad.md"
    path.write_text(
        """---
name: Bad
description: Bad recipe
yield: "1 serving"
prep_time: 10 minutes
cook_time: PT30M
total_time: PT40M
category: Dinner
cuisine: American
protein: beef
methods: [skillet]
keywords: [weeknight]
image: /assets/cook/bad.png
ingredients: ["1 teaspoon salt"]
steps:
  - name: Cook
    text: Cook it.
---
""",
        encoding="utf-8",
    )
    errors = check_source(path)
    assert any("ISO 8601" in error for error in errors)


def test_html_requires_absolute_image(tmp_path: Path) -> None:
    path = tmp_path / "index.html"
    path.write_text(
        """<!DOCTYPE html>
<html><head>
<meta name="robots" content="noindex, nofollow">
<script type="application/ld+json">
{
  "@type": "Recipe",
  "name": "Toast",
  "image": "/assets/cook/toast.png",
  "recipeYield": "1 serving",
  "recipeIngredient": ["1 slice bread"],
  "recipeInstructions": [{"@type": "HowToStep", "text": "Toast the bread."}],
  "prepTime": "PT1M",
  "cookTime": "PT2M",
  "totalTime": "PT3M",
  "recipeCategory": "Dinner",
  "recipeCuisine": "American",
  "keywords": "toast",
  "author": {"@type": "Person", "name": "Sean Frank"}
}
</script>
</head><body></body></html>
""",
        encoding="utf-8",
    )
    errors = check_html(path)
    assert any("absolute" in error for error in errors)
