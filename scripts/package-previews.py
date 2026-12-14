"""Crop actual in-app renders for the scene library."""
from pathlib import Path
from PIL import Image, ImageOps
root = Path(__file__).resolve().parents[1]
out = root / "public/assets/previews"
out.mkdir(parents=True, exist_ok=True)
for path in (root / "docs/screenshots/preview-source").glob("*.png"):
    with Image.open(path) as image:
        if path.stem in ("intro", "wood", "glass"):
            width, height = image.size
            image = image.crop((int(width*.2), int(height*.16), int(width*.8), int(height*.87)))
        card = ImageOps.fit(image.convert("RGB"), (480, 190), Image.Resampling.LANCZOS, centering=(.5, .50))
        card.save(out / (path.stem + ".webp"), quality=87)
