import os
import sys
from pathlib import Path
from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent.parent
SRC_ASSETS = ROOT / "Fufu" / "assets"
SRC_ORIGINAL = ROOT / "Fufu" / "original"
OUT_ASSETS = ROOT / "assets"

# Target max dimension per category (2x-3x CSS display size, crisp & lightweight)
CATEGORY_MAX = {
    "nav": 96,       # displayed at 24-28px -> 3x retina
    "face": 128,     # displayed at 28-36px -> 3x+ retina
    "composer": 96,  # fallback/reference if needed
    "tools": 72,     # displayed at 18-24px -> 3x retina
    "extras": 72,    # displayed at 18-24px -> 3x retina
    "decor": 180,    # bow, peg, clip, tape, lace, bookmark, clasp, daisy, corner
    "paper": 240,    # torn edge, gingham, stamp, ribbon, tab, patch, fold, holes, flowers
    "texture": 320,  # seamless tile texture
}

CAT_ORIGINALS = [
    "shortcat",
    "typing",
    "wait",
    "happy",
    "fail",
    "walk",
    "flower",
    "yarn",
    "paw",
    "peek",
    "idle",
    "laughCat",
    "openCat",
]


def make_seamless_tile(img: Image.Image, blend_ratio: float = 0.14) -> Image.Image:
    """Ensure a texture tiles seamlessly by mirror-offset blending edges if edge diff is noticeable."""
    rgb = img.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    # Measure average horizontal & vertical seam difference
    h_diff = sum(
        abs(px[0, y][c] - px[w - 1, y][c]) for y in range(h) for c in range(3)
    ) / (h * 3)
    v_diff = sum(
        abs(px[x, 0][c] - px[x, h - 1][c]) for x in range(w) for c in range(3)
    ) / (w * 3)
    if h_diff < 5.0 and v_diff < 5.0:
        return rgb

    # Offset by half and cross-fade a narrow border around the seam
    shifted = ImageChops.offset(rgb, w // 2, h // 2)
    bw = max(8, int(w * blend_ratio))
    bh = max(8, int(h * blend_ratio))
    # Build 2D cosine feather mask: 0 at edges, 255 in center
    mask = Image.new("L", (w, h), 255)
    mpx = mask.load()
    for y in range(h):
        fy = 1.0
        if y < bh:
            fy = y / bh
        elif y >= h - bh:
            fy = (h - 1 - y) / bh
        for x in range(w):
            fx = 1.0
            if x < bw:
                fx = x / bw
            elif x >= w - bw:
                fx = (w - 1 - x) / bw
            mpx[x, y] = int(255 * fx * fy)
    # Composite original center over shifted background so edges wrap smoothly
    return Image.composite(rgb, shifted, mask)


def resize_contain(img: Image.Image, max_dim: int) -> Image.Image:
    w, h = img.size
    if max(w, h) <= max_dim:
        return img
    scale = max_dim / max(w, h)
    nw = max(1, round(w * scale))
    nh = max(1, round(h * scale))
    return img.resize((nw, nh), Image.Resampling.LANCZOS)


def main():
    total_in = 0
    total_out = 0
    count = 0

    for category, max_dim in CATEGORY_MAX.items():
        src_dir = SRC_ASSETS / category
        if not src_dir.exists():
            continue
        out_dir = OUT_ASSETS / category
        out_dir.mkdir(parents=True, exist_ok=True)
        for src_file in sorted(src_dir.glob("*.png")):
            total_in += src_file.stat().st_size
            img = Image.open(src_file)
            if category == "texture":
                img = resize_contain(img, max_dim)
                img = make_seamless_tile(img)
                quality = 82
            else:
                img = img.convert("RGBA")
                img = resize_contain(img, max_dim)
                quality = 86
            out_file = out_dir / (src_file.stem + ".webp")
            img.save(out_file, "WEBP", quality=quality, method=6)
            total_out += out_file.stat().st_size
            count += 1

    # Process selected original WebP illustrations (cats, yarn, paw, welcome)
    cats_dir = OUT_ASSETS / "cats"
    cats_dir.mkdir(parents=True, exist_ok=True)
    for name in CAT_ORIGINALS:
        src_file = SRC_ORIGINAL / f"{name}.webp"
        if not src_file.exists():
            print(f"[WARN] Missing original: {src_file}", file=sys.stderr)
            continue
        total_in += src_file.stat().st_size
        img = Image.open(src_file).convert("RGBA")
        max_dim = 320 if name in ("walk", "flower", "shortcat") else 220
        img = resize_contain(img, max_dim)
        out_file = cats_dir / f"{name}.webp"
        img.save(out_file, "WEBP", quality=85, method=6)
        total_out += out_file.stat().st_size
        count += 1

    # Verify every generated WebP decodes cleanly
    for wp in sorted(OUT_ASSETS.rglob("*.webp")):
        with Image.open(wp) as check:
            check.verify()

    print(
        f"Prepared {count} WebP assets: "
        f"{total_in / 1024:.1f} KB -> {total_out / 1024:.1f} KB "
        f"({100 * total_out / max(1, total_in):.1f}%)"
    )
    for sub in sorted(OUT_ASSETS.iterdir()):
        if sub.is_dir():
            sub_files = list(sub.glob("*.webp"))
            sub_kb = sum(f.stat().st_size for f in sub_files) / 1024
            print(f"  assets/{sub.name:10s}: {len(sub_files):2d} files, {sub_kb:6.1f} KB")


if __name__ == "__main__":
    main()
