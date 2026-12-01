"""Draw the home-screen icons. Run from the repo root: python3 scripts/make_icons.py"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
LAGOON = (27, 63, 70)
CREAM = (244, 239, 230)
CLAY = (224, 122, 76)
OUT = Path(__file__).resolve().parents[1] / "icons"


def draw(size, glyph_ratio):
    image = Image.new("RGB", (size, size), LAGOON)
    draw = ImageDraw.Draw(image)
    target = size * glyph_ratio
    best = None
    low, high = 8, size
    while low <= high:
        mid = (low + high) // 2
        font = ImageFont.truetype(FONT, mid)
        box = draw.textbbox((0, 0), "Ñ", font=font)
        height = box[3] - box[1]
        if height <= target:
            best = (font, box)
            low = mid + 1
        else:
            high = mid - 1

    font, box = best
    width = box[2] - box[0]
    x = (size - width) / 2 - box[0]
    y = (size - (box[3] - box[1])) / 2 - box[1] - size * 0.035
    draw.text((x, y), "Ñ", font=font, fill=CREAM)

    bar_w = size * (0.36 if glyph_ratio > 0.5 else 0.3)
    bar_h = max(3, round(size * 0.04))
    bar_y = min(size * 0.78, y + box[3] + size * 0.015)
    bar_x = (size - bar_w) / 2
    draw.rounded_rectangle(
        (bar_x, bar_y, bar_x + bar_w, bar_y + bar_h),
        radius=bar_h / 2,
        fill=CLAY,
    )
    return image


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    draw(192, 0.62).save(OUT / "icon-192.png")
    draw(512, 0.62).save(OUT / "icon-512.png")
    draw(180, 0.62).save(OUT / "apple-touch-icon.png")
    draw(32, 0.7).save(OUT / "favicon-32.png")
    # Maskable icons get cropped to a circle. Keep the mark inside the
    # center 66% so the tilde and the bar survive the mask.
    draw(512, 0.42).save(OUT / "icon-maskable-512.png")


if __name__ == "__main__":
    main()
