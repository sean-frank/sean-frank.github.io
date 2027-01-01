"""Validate recipe source files and the Recipe JSON-LD in the built site.

The check fails CI when a recipe page is missing required schema.org fields,
uses a non-ISO-8601 duration, or points image at a relative URL.
"""

from __future__ import annotations

import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

ISO_DURATION = re.compile(
    r"^P(?!$)(?:\d+Y)?(?:\d+M)?(?:\d+W)?(?:\d+D)?(?:T(?=\d)(?:\d+H)?(?:\d+M)?(?:\d+(?:\.\d+)?S)?)?$"
)
ABS_URL = re.compile(r"^https://seanpfrank\.com/")
REQUIRED_SOURCE = (
    "name",
    "description",
    "yield",
    "prep_time",
    "cook_time",
    "total_time",
    "category",
    "cuisine",
    "protein",
    "methods",
    "keywords",
    "image",
    "ingredients",
    "steps",
)
REQUIRED_LD = (
    "name",
    "image",
    "recipeYield",
    "recipeIngredient",
    "recipeInstructions",
    "prepTime",
    "cookTime",
    "totalTime",
    "recipeCategory",
    "recipeCuisine",
    "keywords",
    "author",
)


class JsonLdParser(HTMLParser):
    """Collect application/ld+json blocks and the robots meta tag."""

    def __init__(self) -> None:
        super().__init__()
        self._in_ld = False
        self._chunks: list[str] = []
        self.blocks: list[str] = []
        self.robots = ""

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        mapping = {key: value or "" for key, value in attrs}
        if tag == "script" and mapping.get("type") == "application/ld+json":
            self._in_ld = True
            self._chunks = []
        if tag == "meta" and mapping.get("name") == "robots":
            self.robots = mapping.get("content", "")

    def handle_endtag(self, tag: str) -> None:
        if tag == "script" and self._in_ld:
            self.blocks.append("".join(self._chunks))
            self._in_ld = False
            self._chunks = []

    def handle_data(self, data: str) -> None:
        if self._in_ld:
            self._chunks.append(data)


def parse_front_matter(text: str) -> dict[str, Any]:
    """Read the YAML front matter from a recipe Markdown file."""
    if not text.startswith("---"):
        raise ValueError("missing front matter")
    end = text.find("\n---", 3)
    if end == -1:
        raise ValueError("unterminated front matter")
    raw = text[3:end]
    try:
        import yaml
    except ImportError as exc:  # pragma: no cover
        raise SystemExit("PyYAML is required: pip install pyyaml") from exc
    data = yaml.safe_load(raw) or {}
    if not isinstance(data, dict):
        raise ValueError("front matter must be a mapping")
    return data


def _duration_ok(value: Any) -> bool:
    return isinstance(value, str) and bool(ISO_DURATION.match(value))


def check_source(path: Path) -> list[str]:
    """Return problems found in one _cook Markdown file."""
    errors: list[str] = []
    try:
        data = parse_front_matter(path.read_text(encoding="utf-8"))
    except ValueError as exc:
        return [f"{path}: {exc}"]
    for key in REQUIRED_SOURCE:
        if key not in data or data[key] in (None, "", []):
            errors.append(f"{path}: missing {key}")
    for key in ("prep_time", "cook_time", "total_time"):
        if key in data and not _duration_ok(data[key]):
            errors.append(f"{path}: {key} must be an ISO 8601 duration")
    image = data.get("image")
    if isinstance(image, str) and not image.startswith("/"):
        errors.append(f"{path}: image must be a site path such as /assets/cook/slug.png")
    ingredients = data.get("ingredients") or []
    if isinstance(ingredients, list):
        if not any(re.search(r"\d", str(item)) for item in ingredients):
            errors.append(f"{path}: recipe ingredients need quantities from the source")
    steps = data.get("steps") or []
    if isinstance(steps, list):
        for index, step in enumerate(steps, start=1):
            if not isinstance(step, dict) or not step.get("name") or not step.get("text"):
                errors.append(f"{path}: step {index} needs name and text")
    return errors


def _recipe_objects(payload: Any) -> list[dict[str, Any]]:
    if isinstance(payload, list):
        found: list[dict[str, Any]] = []
        for item in payload:
            found.extend(_recipe_objects(item))
        return found
    if isinstance(payload, dict):
        if payload.get("@type") == "Recipe":
            return [payload]
        if "@graph" in payload:
            return _recipe_objects(payload["@graph"])
    return []


def _instruction_steps(instructions: Any) -> list[dict[str, Any]]:
    steps: list[dict[str, Any]] = []
    if isinstance(instructions, dict):
        instructions = [instructions]
    if not isinstance(instructions, list):
        return steps
    for item in instructions:
        if not isinstance(item, dict):
            continue
        kind = item.get("@type")
        if kind == "HowToStep":
            steps.append(item)
        elif kind == "HowToSection":
            steps.extend(_instruction_steps(item.get("itemListElement")))
    return steps


def check_html(path: Path) -> list[str]:
    """Return problems found in one built recipe page."""
    errors: list[str] = []
    parser = JsonLdParser()
    parser.feed(path.read_text(encoding="utf-8"))
    if "noindex" not in parser.robots:
        errors.append(f"{path}: cook pages must stay noindex")
    recipes: list[dict[str, Any]] = []
    for block in parser.blocks:
        try:
            payload = json.loads(block)
        except json.JSONDecodeError as exc:
            errors.append(f"{path}: JSON-LD does not parse ({exc})")
            continue
        recipes.extend(_recipe_objects(payload))
    if len(recipes) != 1:
        errors.append(f"{path}: expected one Recipe JSON-LD object, found {len(recipes)}")
        return errors
    recipe = recipes[0]
    for key in REQUIRED_LD:
        if key not in recipe or recipe[key] in (None, "", []):
            errors.append(f"{path}: JSON-LD missing {key}")
    image = recipe.get("image")
    images = image if isinstance(image, list) else [image]
    for item in images:
        if not isinstance(item, str) or not ABS_URL.match(item):
            errors.append(f"{path}: image must be an absolute https://seanpfrank.com URL")
    for key in ("prepTime", "cookTime", "totalTime"):
        if key in recipe and not _duration_ok(recipe[key]):
            errors.append(f"{path}: {key} must be an ISO 8601 duration")
    author = recipe.get("author")
    author_name = author.get("name") if isinstance(author, dict) else author
    if author_name != "Sean Frank":
        errors.append(f"{path}: author must be Sean Frank")
    ingredients = recipe.get("recipeIngredient")
    if not isinstance(ingredients, list) or not ingredients:
        errors.append(f"{path}: recipeIngredient must be a non-empty list")
    elif not any(re.search(r"\d", str(item)) for item in ingredients):
        errors.append(f"{path}: recipeIngredient must include quantities")
    steps = _instruction_steps(recipe.get("recipeInstructions"))
    if not steps:
        errors.append(f"{path}: recipeInstructions must use HowToStep or HowToSection")
    for index, step in enumerate(steps, start=1):
        if not str(step.get("text") or "").strip():
            errors.append(f"{path}: HowToStep {index} is missing text")
    nutrition = recipe.get("nutrition")
    if nutrition is not None:
        if not isinstance(nutrition, dict) or nutrition.get("@type") != "NutritionInformation":
            errors.append(f"{path}: nutrition must be NutritionInformation")
        if not recipe.get("recipeYield"):
            errors.append(f"{path}: nutrition requires recipeYield")
    return errors


def recipe_html_pages(site_dir: Path) -> list[Path]:
    """Return built recipe pages, skipping the index and tonight redirect."""
    pages = []
    cook = site_dir / "cook"
    if not cook.exists():
        return pages
    for path in sorted(cook.glob("*/index.html")):
        if path.parent.name == "today":
            continue
        pages.append(path)
    return pages


def validate(root: Path) -> list[str]:
    """Validate recipe sources and, when present, the built HTML."""
    errors: list[str] = []
    cook_src = root / "_cook"
    sources = sorted(cook_src.glob("*.md"))
    if not sources:
        errors.append(f"{cook_src}: no recipe files")
    for path in sources:
        errors.extend(check_source(path))
    site = root / "_site"
    if site.exists():
        pages = recipe_html_pages(site)
        if len(pages) != len(sources):
            errors.append(
                f"{site}: built {len(pages)} recipe pages from {len(sources)} source files"
            )
        for path in pages:
            errors.extend(check_html(path))
        index = site / "cook" / "index.html"
        if index.exists():
            html = index.read_text(encoding="utf-8")
            if 'id="recipe-search"' not in html:
                errors.append(f"{index}: missing search box")
            if "recipe-card" not in html:
                errors.append(f"{index}: missing recipe cards")
    return errors


def main(argv: list[str] | None = None) -> int:
    """CLI entry: exit 1 when any recipe check fails."""
    args = sys.argv[1:] if argv is None else argv
    root = Path(args[0]).resolve() if args else Path.cwd()
    errors = validate(root)
    for error in errors:
        print(error)
    if errors:
        print(f"{len(errors)} recipe check finding(s)")
        return 1
    print("recipe checks passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
