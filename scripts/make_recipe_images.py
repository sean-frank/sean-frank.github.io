"""Generate simple plated-dish PNGs for recipe JSON-LD and cards.

The cook pages had no photos. These illustrations stand in as the recipe
image until a real photo is added. They are not used as a source of
ingredients or steps.
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "cook"
WIDTH = 1200
HEIGHT = 900


def _font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    name = "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"
    path = Path("/usr/share/fonts/truetype/dejavu") / name
    if path.exists():
        return ImageFont.truetype(str(path), size)
    return ImageFont.load_default()


def _plate(draw: ImageDraw.ImageDraw, fill: tuple[int, int, int]) -> None:
    draw.ellipse((180, 90, 1020, 810), fill=(245, 245, 240), outline=(210, 210, 200), width=8)
    draw.ellipse((230, 140, 970, 760), fill=fill)


def _label(draw: ImageDraw.ImageDraw, title: str) -> None:
    font = _font(42, bold=True)
    bbox = draw.textbbox((0, 0), title, font=font)
    text_w = bbox[2] - bbox[0]
    draw.rounded_rectangle(
        (40, 800, 1160, 880),
        radius=16,
        fill=(15, 23, 42),
    )
    draw.text(((WIDTH - text_w) / 2, 818), title, font=font, fill=(248, 250, 252))


def taco_rice_bowl() -> Image.Image:
    image = Image.new("RGB", (WIDTH, HEIGHT), (232, 220, 196))
    draw = ImageDraw.Draw(image)
    _plate(draw, (250, 244, 230))
    draw.ellipse((280, 220, 620, 520), fill=(245, 245, 240))  # rice
    draw.ellipse((560, 240, 920, 560), fill=(120, 62, 42))  # beef
    draw.ellipse((400, 470, 820, 740), fill=(46, 125, 70))  # broccoli
    draw.ellipse((700, 500, 860, 640), fill=(176, 42, 42))  # salsa
    _label(draw, "Taco rice bowl")
    return image


def chicken_thighs() -> Image.Image:
    image = Image.new("RGB", (WIDTH, HEIGHT), (226, 214, 190))
    draw = ImageDraw.Draw(image)
    _plate(draw, (248, 242, 228))
    draw.rounded_rectangle((300, 220, 620, 520), radius=80, fill=(196, 132, 62))
    draw.rounded_rectangle((560, 260, 900, 560), radius=80, fill=(184, 118, 52))
    draw.ellipse((340, 500, 860, 760), fill=(46, 125, 70))
    draw.ellipse((250, 560, 430, 740), fill=(245, 245, 240))
    _label(draw, "Chicken thighs, broccoli, rice")
    return image


def spaghetti() -> Image.Image:
    image = Image.new("RGB", (WIDTH, HEIGHT), (236, 226, 210))
    draw = ImageDraw.Draw(image)
    _plate(draw, (250, 244, 230))
    draw.ellipse((300, 200, 900, 700), fill=(168, 48, 36))
    for offset in range(0, 360, 28):
        draw.arc((340, 240 + offset // 8, 860, 520 + offset // 8), 200, 340, fill=(232, 206, 120), width=10)
    draw.ellipse((760, 180, 1040, 420), fill=(46, 125, 70))
    _label(draw, "Meat sauce spaghetti")
    return image


def ny_strip() -> Image.Image:
    image = Image.new("RGB", (WIDTH, HEIGHT), (228, 216, 198))
    draw = ImageDraw.Draw(image)
    _plate(draw, (248, 242, 228))
    draw.rounded_rectangle((280, 240, 780, 560), radius=40, fill=(122, 52, 42))
    draw.ellipse((760, 220, 1040, 500), fill=(214, 176, 92))
    draw.ellipse((340, 540, 860, 780), fill=(46, 125, 70))
    _label(draw, "Skillet NY strip")
    return image


def main() -> None:
    """Write one PNG per current recipe slug."""
    OUT.mkdir(parents=True, exist_ok=True)
    dishes = {
        "taco-rice-bowl.png": taco_rice_bowl,
        "beef-rice-bowl.png": taco_rice_bowl,
        "chicken-thighs-broccoli-rice.png": chicken_thighs,
        "one-pot-meat-sauce-spaghetti.png": spaghetti,
        "skillet-ny-strip.png": ny_strip,
    }
    for name, factory in dishes.items():
        factory().save(OUT / name, format="PNG", optimize=True)
        print(OUT / name)


if __name__ == "__main__":
    main()
