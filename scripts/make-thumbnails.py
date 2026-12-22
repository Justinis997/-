"""Build web thumbnails without camera metadata, preserving orientation and color."""
from pathlib import Path
import sys

from PIL import Image, ImageOps

photos = Path(sys.argv[1])
for source in (photos / "full").glob("*/*.jpg"):
    target = photos / "thumbnails" / source.parent.name / source.name
    with Image.open(source) as image:
        preview = ImageOps.exif_transpose(image)
        preview.thumbnail((560, 560), Image.Resampling.LANCZOS)
        preview.save(target, quality=70, optimize=True, icc_profile=image.info.get("icc_profile"))
