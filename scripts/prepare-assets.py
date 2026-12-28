import shutil
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC_ASSETS = ROOT / "Fufu3" / "assets"
SRC_ORIGINAL = ROOT / "Fufu3" / "original"
OUT_ASSETS = ROOT / "assets"

CATEGORY_MAX = {
    "composer": 180,
    "tools": 96,
    "extras": 96,
    "decor": 404,
    "paper": 404,
    "texture": 480,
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


def make_seamless_tile(img: Image.Image, blend_ratio: float = 0.12) -> Image.Image:
    rgb = img.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    h_diff = sum(abs(px[0, y][c] - px[w - 1, y][c]) for y in range(h) for c in range(3)) / (h * 3)
    v_diff = sum(abs(px[x, 0][c] - px[x, h - 1][c]) for x in range(w) for c in range(3)) / (w * 3)
    if h_diff < 5.0 and v_diff < 5.0:
        return rgb
    shifted = ImageChops.offset(rgb, w // 2, h // 2)
    bw = max(8, int(w * blend_ratio))
    bh = max(8, int(h * blend_ratio))
    mask = Image.new("L", (w, h), 255)
    mpx = mask.load()
    for y in range(h):
        fy = y / bh if y < bh else ((h - 1 - y) / bh if y >= h - bh else 1.0)
        for x in range(w):
            fx = x / bw if x < bw else ((w - 1 - x) / bw if x >= w - bw else 1.0)
            mpx[x, y] = int(255 * fx * fy)
    return Image.composite(rgb, shifted, mask)


def resize_contain(img: Image.Image, max_dim: int) -> Image.Image:
    w, h = img.size
    if max(w, h) <= max_dim:
        return img
    scale = max_dim / max(w, h)
    return img.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.Resampling.LANCZOS)


def add_diecut_sticker_border(
    img_rgba: Image.Image,
    border_px: int = 5,
    border_color=(255, 251, 247, 255),
) -> Image.Image:
    """Create a crisp die-cut solid white paper sticker border around transparent artwork."""
    w, h = img_rgba.size
    pad = border_px + 4
    canvas = Image.new("RGBA", (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    canvas.paste(img_rgba, (pad, pad), img_rgba)
    alpha = canvas.getchannel("A")
    k = border_px * 2 + 1
    dilated = alpha.filter(ImageFilter.MaxFilter(k)).filter(ImageFilter.GaussianBlur(0.5))
    border_alpha = dilated.point(lambda a: min(255, int(a * 1.5)) if a > 20 else 0)
    sticker = Image.new("RGBA", canvas.size, border_color)
    sticker.putalpha(border_alpha)
    sticker.alpha_composite(canvas)
    return sticker


def main():
    total_out = 0
    count = 0

    for category, max_dim in CATEGORY_MAX.items():
        src_dir = SRC_ASSETS / category
        if not src_dir.exists():
            continue
        out_dir = OUT_ASSETS / category
        out_dir.mkdir(parents=True, exist_ok=True)
        for src_file in sorted(src_dir.glob("*.png")):
            img = Image.open(src_file)
            if category == "texture":
                img = resize_contain(img, max_dim)
                img = make_seamless_tile(img)
                quality = 88
            elif category == "composer":
                # 输入框 4 枚手绘图标：轻度提亮对比与锐度，让暖棕轮廓清脆醒目
                img = img.convert("RGBA")
                img = resize_contain(img, max_dim)
                rgb = img.convert("RGB")
                rgb = ImageEnhance.Contrast(rgb).enhance(1.14)
                rgb = ImageEnhance.Color(rgb).enhance(1.12)
                rgb = ImageEnhance.Sharpness(rgb).enhance(1.22)
                out_c = rgb.convert("RGBA")
                out_c.putalpha(img.getchannel("A"))
                img = out_c
                quality = 94
            else:
                img = img.convert("RGBA")
                img = resize_contain(img, max_dim)
                quality = 92
            out_file = out_dir / (src_file.stem + ".webp")
            img.save(out_file, "WEBP", quality=quality, method=6)
            total_out += out_file.stat().st_size
            count += 1

    # 原画猫咪：walk / flower 原尺寸锐化 + 干净实心白贴纸边
    cats_dir = OUT_ASSETS / "cats"
    cats_dir.mkdir(parents=True, exist_ok=True)
    for name in CAT_ORIGINALS:
        src_file = SRC_ORIGINAL / f"{name}.webp"
        if not src_file.exists():
            print(f"[WARN] Missing original: {src_file}", file=sys.stderr)
            continue
        out_file = cats_dir / f"{name}.webp"
        if name in ("walk", "flower"):
            im = Image.open(src_file).convert("RGBA")
            im = ImageEnhance.Sharpness(im).enhance(1.18)
            sticker = add_diecut_sticker_border(im, border_px=5, border_color=(255, 251, 247, 255))
            sticker.save(out_file, "WEBP", quality=95, method=6)
        else:
            shutil.copy2(src_file, out_file)
        total_out += out_file.stat().st_size
        count += 1

    # Welcome assets are exported by scripts/export-welcome.cjs.
    import subprocess
    subprocess.run(["node", str(ROOT / "scripts" / "export-welcome.cjs")], check=True)

    for wp in sorted(OUT_ASSETS.rglob("*.webp")):
        with Image.open(wp) as check:
            check.verify()

    print(f"Prepared {count} HD sticker WebP assets: {total_out / 1024:.1f} KB total")


if __name__ == "__main__":
    main()
