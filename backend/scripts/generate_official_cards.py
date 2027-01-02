"""
Generate cohesive, branded MiniChat official greeting cards for Welcome,
Birthday, and all 8 seasonal occasions using MiniChat's real app icons
(`mobile/assets/images/icons/*.png`).

Outputs optimized 1200x675 (16:9) JPEGs into `backend/uploads/official/`.
"""

from __future__ import annotations
import random
from pathlib import Path
from typing import Tuple

from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
ICONS_DIR = REPO_ROOT / "mobile" / "assets" / "images" / "icons"
OUT_DIR = REPO_ROOT / "backend" / "uploads" / "official"

WIDTH, HEIGHT = 1200, 675


def _load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    candidates = (
        [
            ("/System/Library/Fonts/Avenir Next.ttc", 2),  # Bold
            ("/System/Library/Fonts/HelveticaNeue.ttc", 1),  # Bold
            ("/System/Library/Fonts/SFCompactRounded.ttf", 0),
        ]
        if bold
        else [
            ("/System/Library/Fonts/Avenir Next.ttc", 0),  # Regular/Medium
            ("/System/Library/Fonts/HelveticaNeue.ttc", 0),
            ("/System/Library/Fonts/SFCompactRounded.ttf", 0),
        ]
    )
    for path, idx in candidates:
        if Path(path).exists():
            try:
                return ImageFont.truetype(path, size=size, index=idx)
            except Exception:
                continue
    return ImageFont.load_default()


def _lerp_color(c1: Tuple[int, int, int], c2: Tuple[int, int, int], t: float) -> Tuple[int, int, int]:
    return (
        int(c1[0] + (c2[0] - c1[0]) * t),
        int(c1[1] + (c2[1] - c1[1]) * t),
        int(c1[2] + (c2[2] - c1[2]) * t),
    )


def _create_gradient_bg(
    top_left: Tuple[int, int, int],
    bottom_right: Tuple[int, int, int],
    glow_color: Tuple[int, int, int],
) -> Image.Image:
    # Fast low-res gradient upscaled smoothly for silky banding-free color
    sw, sh = 240, 135
    grad = Image.new("RGB", (sw, sh))
    px = grad.load()
    for y in range(sh):
        ty = y / max(1, sh - 1)
        for x in range(sw):
            tx = x / max(1, sw - 1)
            t = 0.55 * tx + 0.45 * ty
            px[x, y] = _lerp_color(top_left, bottom_right, t)
    bg = grad.resize((WIDTH, HEIGHT), Image.Resampling.BICUBIC).convert("RGBA")

    # Soft radial spotlight behind the icon on the left
    glow = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow)
    cx, cy = 310, HEIGHT // 2
    for r in range(360, 20, -18):
        alpha = int(52 * ((1 - r / 360) ** 1.8))
        gdraw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(*glow_color, alpha))
    # Secondary subtle accent glow at top-right
    rx, ry = WIDTH - 140, 110
    for r in range(280, 20, -20):
        alpha = int(28 * ((1 - r / 280) ** 2.0))
        gdraw.ellipse((rx - r, ry - r, rx + r, ry + r), fill=(*glow_color, alpha))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=28))
    return Image.alpha_composite(bg, glow)


def _draw_sparkles(
    canvas: Image.Image,
    accent: Tuple[int, int, int],
    seed: int,
) -> Image.Image:
    rng = random.Random(seed)
    overlay = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    # Subtle ambient geometric rings
    for radius, alpha in [(230, 18), (305, 11)]:
        cx, cy = 310, HEIGHT // 2
        draw.ellipse(
            (cx - radius, cy - radius, cx + radius, cy + radius),
            outline=(255, 255, 255, alpha),
            width=2,
        )

    # Soft bokeh dots & crisp 4-point stars
    for _ in range(26):
        x = rng.randint(40, WIDTH - 40)
        y = rng.randint(40, HEIGHT - 40)
        # Keep text zone clean
        if 520 < x < 1090 and 190 < y < 485:
            continue
        size = rng.randint(2, 6)
        alpha = rng.randint(35, 110)
        color = accent if rng.random() < 0.45 else (255, 255, 255)
        draw.ellipse((x - size, y - size, x + size, y + size), fill=(*color, alpha))

    for _ in range(10):
        x = rng.randint(60, WIDTH - 60)
        y = rng.randint(50, HEIGHT - 50)
        if 500 < x < 1100 and 180 < y < 495:
            continue
        arm = rng.randint(7, 14)
        alpha = rng.randint(70, 160)
        col = (*accent, alpha) if rng.random() < 0.5 else (255, 255, 255, alpha)
        pts = [
            (x, y - arm),
            (x + arm * 0.24, y - arm * 0.24),
            (x + arm, y),
            (x + arm * 0.24, y + arm * 0.24),
            (x, y + arm),
            (x - arm * 0.24, y + arm * 0.24),
            (x - arm, y),
            (x - arm * 0.24, y - arm * 0.24),
        ]
        draw.polygon(pts, fill=col)

    return Image.alpha_composite(canvas, overlay)


def _rounded_mask(size: int, radius: int) -> Image.Image:
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    draw.rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    return mask


def _render_card(
    out_name: str,
    icon_file: str,
    title_lines: Tuple[str, ...],
    subtitle: str,
    top_left: Tuple[int, int, int],
    bottom_right: Tuple[int, int, int],
    accent: Tuple[int, int, int],
    seed: int,
) -> Path:
    canvas = _create_gradient_bg(top_left, bottom_right, accent)
    canvas = _draw_sparkles(canvas, accent, seed=seed)

    # Load and place the official MiniChat app icon in a crisp rounded squircle
    icon_path = ICONS_DIR / icon_file
    icon_size = 336
    icon_radius = 78
    icon_img = Image.open(icon_path).convert("RGBA").resize((icon_size, icon_size), Image.Resampling.LANCZOS)
    mask = _rounded_mask(icon_size, icon_radius)
    rounded_icon = Image.new("RGBA", (icon_size, icon_size), (0, 0, 0, 0))
    rounded_icon.paste(icon_img, (0, 0), mask)

    ix = 310 - icon_size // 2
    iy = HEIGHT // 2 - icon_size // 2

    # Soft elevated drop shadow behind the icon
    shadow = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(shadow)
    sdraw.rounded_rectangle(
        (ix + 6, iy + 18, ix + icon_size + 6, iy + icon_size + 18),
        radius=icon_radius,
        fill=(0, 0, 0, 125),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=24))
    canvas = Image.alpha_composite(canvas, shadow)
    canvas.alpha_composite(rounded_icon, (ix, iy))

    # Subtle 2px glass rim around icon
    rim = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    rdraw = ImageDraw.Draw(rim)
    rdraw.rounded_rectangle(
        (ix, iy, ix + icon_size - 1, iy + icon_size - 1),
        radius=icon_radius,
        outline=(255, 255, 255, 55),
        width=2,
    )
    canvas = Image.alpha_composite(canvas, rim)

    # Right-side typography
    draw = ImageDraw.Draw(canvas)
    tx = 545

    # Official pill badge
    pill_font = _load_font(20, bold=True)
    badge_text = "MINICHAT OFFICIAL"
    bbox = draw.textbbox((0, 0), badge_text, font=pill_font)
    bw, bh = bbox[2] - bbox[0], bbox[3] - bbox[1]
    pill_pad_x, pill_pad_y = 20, 10
    pill_y = 185
    pill_layer = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    pdraw = ImageDraw.Draw(pill_layer)
    pdraw.rounded_rectangle(
        (tx, pill_y, tx + bw + pill_pad_x * 2, pill_y + bh + pill_pad_y * 2),
        radius=22,
        fill=(*accent, 52),
        outline=(*accent, 145),
        width=2,
    )
    canvas = Image.alpha_composite(canvas, pill_layer)
    draw = ImageDraw.Draw(canvas)
    draw.text(
        (tx + pill_pad_x, pill_y + pill_pad_y - 2),
        badge_text,
        font=pill_font,
        fill=(255, 245, 240, 235),
    )

    # Bold headline
    title_font = _load_font(74, bold=True)
    ty = 252
    for line in title_lines:
        draw.text((tx, ty), line, font=title_font, fill=(255, 255, 255, 255))
        ty += 84

    # Clean subtitle
    sub_font = _load_font(28, bold=False)
    draw.text((tx, ty + 16), subtitle, font=sub_font, fill=(226, 232, 240, 215))

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / out_name
    canvas.convert("RGB").save(out_path, format="JPEG", quality=92, optimize=True)
    return out_path


CARDS = [
    (
        "welcome.jpg",
        "classic.png",
        ("Welcome to", "MiniChat"),
        "Fast, private & made for your circle",
        (10, 20, 48),
        (26, 16, 42),
        (255, 107, 85),
        101,
    ),
    (
        "new_year.jpg",
        "new_year.png",
        ("Happy", "New Year"),
        "Cheers to a bright & joyful year ahead",
        (8, 16, 42),
        (22, 20, 56),
        (245, 190, 75),
        102,
    ),
    (
        "birthday.jpg",
        "rose_gold.png",
        ("Happy", "Birthday"),
        "Wishing you joy, laughter & celebration",
        (38, 18, 36),
        (56, 28, 42),
        (244, 152, 132),
        103,
    ),
    (
        "christmas.jpg",
        "christmas.png",
        ("Merry", "Christmas"),
        "Warm wishes, cozy moments & holiday cheer",
        (9, 34, 40),
        (16, 48, 44),
        (239, 90, 72),
        104,
    ),
    (
        "valentine.jpg",
        "valentine.png",
        ("Happy", "Valentine's"),
        "Celebrating love, warmth & special moments",
        (48, 12, 34),
        (76, 18, 46),
        (244, 104, 146),
        105,
    ),
    (
        "easter.jpg",
        "easter.png",
        ("Happy", "Easter"),
        "Bright spring days & joyful new beginnings",
        (32, 24, 58),
        (52, 34, 72),
        (244, 148, 190),
        106,
    ),
    (
        "eid_al_fitr.jpg",
        "eid_al_fitr.png",
        ("Eid", "Mubarak"),
        "Peace, joy & blessings on Eid al-Fitr",
        (10, 32, 46),
        (14, 50, 52),
        (245, 186, 72),
        107,
    ),
    (
        "eid_al_adha.jpg",
        "eid_al_adha.png",
        ("Eid", "Mubarak"),
        "Warmth, kindness & blessings on Eid al-Adha",
        (8, 38, 34),
        (16, 56, 44),
        (242, 196, 86),
        108,
    ),
    (
        "halloween.jpg",
        "halloween.png",
        ("Happy", "Halloween"),
        "Spooky thrills, sweet treats & fun vibes",
        (24, 14, 44),
        (46, 20, 56),
        (249, 132, 44),
        109,
    ),
    (
        "diwali.jpg",
        "diwali.png",
        ("Happy", "Diwali"),
        "May the Festival of Lights brighten your year",
        (42, 16, 36),
        (68, 28, 24),
        (250, 178, 52),
        110,
    ),
]


def main() -> None:
    for cfg in CARDS:
        out_path = _render_card(*cfg)
        print(f"Generated {out_path.name} ({out_path.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
