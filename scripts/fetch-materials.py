"""Fetch and normalize CC0 texture sets. Bundled output is used offline."""
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path
from subprocess import check_output
from zipfile import ZipFile
from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / "public" / "assets" / "materials"
SETS = {"concrete": "Concrete034", "brick": "Bricks059", "wood": "Wood093",
        "metal": "Metal032", "stone": "Rock030", "ceramic": "Marble012"}
MAPS = {"Color": "color", "NormalGL": "normal", "Roughness": "rough",
        "AmbientOcclusion": "ao", "Metalness": "metal"}

def fetch(entry):
    material, asset = entry
    dest = ROOT / material
    dest.mkdir(exist_ok=True, parents=True)
    url = f"https://ambientcg.com/get?file={asset}_1K-JPG.zip"
    archive = ZipFile(BytesIO(check_output(['curl.exe', '-fsSL', '--retry', '2', '--max-time', '35', url])))
    written = []
    for name in archive.namelist():
        for suffix, key in MAPS.items():
            if not name.endswith(f"_{suffix}.jpg"):
                continue
            image = Image.open(BytesIO(archive.read(name)))
            if material == "brick":
                image = image.crop((70, 24, 132, 60))
            image.thumbnail((1024, 1024))
            image.convert("RGB").save(dest / f"{key}.webp", quality=89 if key == "normal" else 85)
            written.append(key)
    if not {"color", "normal", "rough"} <= set(written):
        raise ValueError(f"Incomplete set: {asset}")
    print(material, sorted(written))

if __name__ == "__main__":
    with ThreadPoolExecutor() as pool:
        list(pool.map(fetch, SETS.items()))
