"""Generate the packaged icons from the two PNGs in icons/source using Pillow.

Run from src-tauri: python scripts/make_icons.py
"""

from pathlib import Path

from PIL import Image, ImageDraw

from android_icons import write_android_icons

HERE = Path(__file__).resolve().parent.parent
ICONS = HERE / "icons"
SOURCES = ICONS / "source"
DESKTOP_SIZE = 1024
DESKTOP_CORNER_RADIUS = 224
WINDOWS_SIZES = (16, 20, 24, 32, 40, 48, 64, 96, 128, 256)


def load_source(name: str) -> Image.Image:
    with Image.open(SOURCES / name) as image:
        return image.convert("RGBA")


def write_desktop_icons(foreground: Image.Image, background: Image.Image) -> None:
    # Desktop tiles carry their own outline. Android applies its launcher mask.
    tile = Image.alpha_composite(background, foreground).resize(
        (DESKTOP_SIZE, DESKTOP_SIZE), Image.Resampling.LANCZOS
    )
    outline = Image.new("L", tile.size)
    ImageDraw.Draw(outline).rounded_rectangle(
        (0, 0, tile.width - 1, tile.height - 1), DESKTOP_CORNER_RADIUS, fill=255
    )
    tile.putalpha(outline)

    for size, name in ((32, "32x32.png"), (128, "128x128.png"), (256, "128x128@2x.png")):
        tile.resize((size, size), Image.Resampling.LANCZOS).save(ICONS / name)

    tile.save(ICONS / "icon.ico", sizes=[(size, size) for size in WINDOWS_SIZES])
    tile.save(ICONS / "icon.icns")


def main() -> None:
    foreground = load_source("foreground.png")
    background = load_source("background.png")
    if foreground.size != background.size or foreground.width != foreground.height:
        raise ValueError("Icon sources must be matching square PNGs")
    if background.getchannel("A").getextrema() != (255, 255):
        raise ValueError("The icon background must be opaque")

    write_desktop_icons(foreground, background)
    write_android_icons(foreground, background, HERE / "gen" / "android" / "app" / "src" / "main" / "res")


if __name__ == "__main__":
    main()
