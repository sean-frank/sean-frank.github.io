#!/usr/bin/env python3
"""Write simple plated-dish JPEGs used as Recipe JSON-LD images."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parents[1] / "assets" / "cook"
OUT.mkdir(parents=True, exist_ok=True)

DISHES = {
    "beef-rice-bowl": ("Beef and rice bowl", (176, 92, 64), (232, 214, 170), (76, 140, 74)),
    "beef-taco-bowl": ("Beef taco bowl", (168, 78, 52), (236, 220, 176), (86, 148, 72)),
    "chicken-thighs-broccoli-rice": ("Chicken thighs, broccoli, rice", (214, 168, 92), (236, 224, 186), (70, 136, 68)),
    "instant-pot-taco-rice-bowl": ("Instant Pot taco rice bowl", (170, 84, 56), (230, 216, 178), (78, 142, 70)),
    "one-pot-meat-sauce-spaghetti": ("Meat sauce spaghetti", (168, 52, 42), (232, 206, 120), (72, 132, 64)),
    "seared-chicken-thighs-rice-broccoli": ("Seared chicken thighs", (210, 164, 88), (238, 226, 188), (68, 134, 66)),
    "skillet-chicken-broccoli-rice": ("Skillet chicken and broccoli", (222, 186, 120), (234, 222, 184), (74, 140, 70)),
    "skillet-meat-sauce-spaghetti": ("Skillet meat sauce spaghetti", (164, 50, 40), (230, 204, 118), (70, 130, 62)),
    "skillet-ny-strip": ("Skillet NY strip", (122, 62, 48), (214, 186, 120), (72, 136, 68)),
    "taco-rice-bowl": ("Taco rice bowl", (172, 86, 54), (232, 216, 174), (80, 144, 72)),
    "taco-rice-bowl-roasted": ("Taco rice bowl, roasted broccoli", (174, 88, 56), (234, 218, 176), (82, 146, 74)),
}


def font(size):
    for path in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    ):
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def draw_dish(name, protein, starch, veg):
    img = Image.new("RGB", (1200, 900), (42, 36, 32))
    draw = ImageDraw.Draw(img)
    draw.ellipse((140, 90, 1060, 810), fill=(236, 232, 224), outline=(210, 204, 194), width=8)
    draw.ellipse((250, 190, 950, 710), fill=(248, 246, 240))
    draw.ellipse((300, 250, 620, 560), fill=starch)
    draw.ellipse((560, 240, 900, 560), fill=protein)
    draw.ellipse((430, 500, 780, 680), fill=veg)
    title = font(42)
    bbox = draw.textbbox((0, 0), name, font=title)
    tw = bbox[2] - bbox[0]
    draw.text(((1200 - tw) / 2, 820), name, fill=(236, 232, 224), font=title)
    return img


def main():
    for slug, (name, protein, starch, veg) in DISHES.items():
        path = OUT / f"{slug}.jpg"
        draw_dish(name, protein, starch, veg).save(path, "JPEG", quality=86, optimize=True)
        print(path)


if __name__ == "__main__":
    main()
