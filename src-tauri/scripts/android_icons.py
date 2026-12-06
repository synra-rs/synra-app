"""Render the two adaptive layers and the legacy Android launcher icons."""

from pathlib import Path

from PIL import Image, ImageDraw

DENSITIES = (("mdpi", 1), ("hdpi", 1.5), ("xhdpi", 2), ("xxhdpi", 3), ("xxxhdpi", 4))
ADAPTIVE_SIZE_DP = 108
# Android reserves a central 66 dp safe zone. Leave space for antialiasing.
ADAPTIVE_MARK_DP = 64
LEGACY_SIZE_DP = 48
LEGACY_MARK_DP = 38
LEGACY_RADIUS_DP = 10


def crop_mark(foreground: Image.Image) -> Image.Image:
    alpha = foreground.getchannel("A")
    bounds = alpha.point(lambda value: 255 if value >= 32 else 0).getbbox()
    if bounds is None:
        raise ValueError("Android launcher foreground has no visible mark")
    left, top, right, bottom = bounds
    return foreground.crop((left - 2, top - 2, right + 2, bottom + 2))


def place_mark(canvas: Image.Image, mark: Image.Image, side: int) -> None:
    resized = mark.copy()
    resized.thumbnail((side, side), Image.Resampling.LANCZOS)
    offset = ((canvas.width - resized.width) // 2, (canvas.height - resized.height) // 2)
    canvas.alpha_composite(resized, offset)


def save_legacy_icons(directory: Path, mark: Image.Image, background: Image.Image, scale: float) -> None:
    size = int(LEGACY_SIZE_DP * scale)
    # Draw masks larger than the output so round and rounded edges antialias cleanly.
    supersample = 4
    render_size = size * supersample
    composite = background.resize((render_size, render_size), Image.Resampling.LANCZOS)
    place_mark(composite, mark, int(LEGACY_MARK_DP * scale * supersample))

    bounds = (0, 0, render_size - 1, render_size - 1)
    for filename in ("ic_launcher.png", "ic_launcher_round.png"):
        mask = Image.new("L", composite.size)
        draw = ImageDraw.Draw(mask)
        if filename == "ic_launcher_round.png":
            draw.ellipse(bounds, fill=255)
        else:
            draw.rounded_rectangle(bounds, radius=LEGACY_RADIUS_DP * scale * supersample, fill=255)
        icon = composite.copy()
        icon.putalpha(mask)
        icon.resize((size, size), Image.Resampling.LANCZOS).save(directory / filename)


def write_android_icons(foreground: Image.Image, background: Image.Image, resources: Path) -> None:
    mark = crop_mark(foreground)
    for density, scale in DENSITIES:
        directory = resources / f"mipmap-{density}"
        directory.mkdir(parents=True, exist_ok=True)
        size = int(ADAPTIVE_SIZE_DP * scale)
        layer = Image.new("RGBA", (size, size))
        place_mark(layer, mark, int(ADAPTIVE_MARK_DP * scale))
        layer.save(directory / "ic_launcher_foreground.png")
        background.resize(layer.size, Image.Resampling.LANCZOS).save(directory / "ic_launcher_background.png")
        save_legacy_icons(directory, mark, background, scale)
