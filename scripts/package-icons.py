"""Generate Windows PNG sizes and a multiresolution ICO from the studio render."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
icons = root / "src-tauri" / "icons"
icons.mkdir(parents=True, exist_ok=True)
source = Image.open(root / "public/assets/branding/icon.png").convert("RGBA")
sizes = [1024, 512, 256, 128, 64, 48, 32, 24, 16]
for size in sizes:
    source.resize((size, size), Image.Resampling.LANCZOS).save(icons / f"{size}.png")
source.save(icons / "icon.ico", sizes=[(size, size) for size in sizes if size <= 256])
