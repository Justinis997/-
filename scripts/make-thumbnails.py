"""Build responsive WebP thumbnails and lightbox images without camera metadata."""
from pathlib import Path
import sys

from PIL import Image, ImageOps

photos = Path(sys.argv[1])
THUMBNAIL_WIDTHS = (240, 360, 480)
FULL_WIDTHS = (1000, 1400)


def save_resized(base, target, width, quality, icc_profile):
    target_width = min(width, base.width)
    height = round(base.height * target_width / base.width)
    resized = base.resize((target_width, height), Image.Resampling.LANCZOS)
    resized.save(target, "WEBP", quality=quality, method=6, icc_profile=icc_profile)


for source in (photos / "full").glob("*/*.jpg"):
    with Image.open(source) as image:
        icc_profile = image.info.get("icc_profile")
        base = ImageOps.exif_transpose(image)
        for width in THUMBNAIL_WIDTHS:
            target = photos / "thumbnails" / source.parent.name / f"{source.stem}-{width}.webp"
            save_resized(base, target, width, 70, icc_profile)
        for width in FULL_WIDTHS:
            target = photos / "full" / source.parent.name / f"{source.stem}-{width}.webp"
            save_resized(base, target, width, 72, icc_profile)
