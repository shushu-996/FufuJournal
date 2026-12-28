import shutil
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC_ASSETS = ROOT / "Fufu" / "assets"
SRC_ORIGINAL = ROOT / "Fufu" / "original"
OUT_ASSETS = ROOT / "assets"

# 保持 3x Retina 高清锐利，绝不把关键装饰和图标压糊
CATEGORY_MAX = {
    "nav": 160,       # 32-36px 显示 -> 4x+ 超清
    "face": 180,      # 第 8 格芙芙
    "composer": 180,  # 输入框 4 枚手绘原画图标
    "tools": 96,
    "extras": 96,
    "decor": 404,     # 完整保留 lace(403), bow(311), daisy(344), tape(336), clasp(226), peg(252)
    "paper": 404,     # 完整保留 patch(401), torn(379), ribbon(383), tab(395), gingham(394)
    "texture": 480,   # 高清无缝织布与纸纹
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


def tint_fabric(img_rgba: Image.Image, rgb_tint: tuple[int, int, int], strength: float = 0.85, contrast: float = 1.08) -> Image.Image:
    """Multiply-tint a cream woven fabric PNG while preserving its real linen weave & stitched border."""
    r0, g0, b0 = rgb_tint
    alpha = img_rgba.getchannel("A")
    rgb = img_rgba.convert("RGB")
    if contrast != 1.0:
        rgb = ImageEnhance.Contrast(rgb).enhance(contrast)
    overlay = Image.new("RGB", rgb.size, (r0, g0, b0))
    multiplied = ImageChops.multiply(rgb, overlay)
    blended = Image.blend(rgb, multiplied, strength)
    out = blended.convert("RGBA")
    out.putalpha(alpha)
    return out


def add_diecut_sticker_border(img_rgba: Image.Image, border_px: int = 5, border_color=(255, 250, 246, 255)) -> Image.Image:
    """Create a crisp die-cut sticker white border around transparent artwork (zero muddy blur)."""
    w, h = img_rgba.size
    pad = border_px + 4
    canvas = Image.new("RGBA", (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    canvas.paste(img_rgba, (pad, pad), img_rgba)
    alpha = canvas.getchannel("A")
    # Dilate alpha cleanly via MaxFilter
    k = border_px * 2 + 1
    dilated = alpha.filter(ImageFilter.MaxFilter(k)).filter(ImageFilter.GaussianBlur(0.6))
    border_alpha = dilated.point(lambda a: min(255, int(a * 1.4)) if a > 24 else 0)
    sticker = Image.new("RGBA", canvas.size, border_color)
    sticker.putalpha(border_alpha)
    sticker.alpha_composite(canvas)
    return sticker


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
                quality = 88
            else:
                img = img.convert("RGBA")
                img = resize_contain(img, max_dim)
                quality = 92
            out_file = out_dir / (src_file.stem + ".webp")
            img.save(out_file, "WEBP", quality=quality, method=6)
            total_out += out_file.stat().st_size
            count += 1

    # 1. 原画猫咪：walk / flower 原尺寸保留（绝不缩压糊化！），并生成清晰白边贴纸版用于欢迎页封面
    cats_dir = OUT_ASSETS / "cats"
    cats_dir.mkdir(parents=True, exist_ok=True)
    for name in CAT_ORIGINALS:
        src_file = SRC_ORIGINAL / f"{name}.webp"
        if not src_file.exists():
            print(f"[WARN] Missing original: {src_file}", file=sys.stderr)
            continue
        total_in += src_file.stat().st_size
        out_file = cats_dir / f"{name}.webp"
        if name in ("walk", "flower"):
            # 优先取更高质量原画（v5 42.9KB / 49.6KB 与 Fufu/original 同源同尺寸但码率更高）
            v5_src = ROOT.parent / "芙芙手账素材-v5" / f"{name}.webp"
            best_src = v5_src if (v5_src.exists() and v5_src.stat().st_size > src_file.stat().st_size) else src_file
            im = Image.open(best_src).convert("RGBA")
            # 轻度锐化线稿 + 制作精致实心白描边贴纸（消除发糊与灰影）
            im = ImageEnhance.Sharpness(im).enhance(1.18)
            sticker = add_diecut_sticker_border(im, border_px=5, border_color=(255, 250, 245, 255))
            sticker.save(out_file, "WEBP", lossless=False, quality=95, method=6)
        else:
            # 其余猫咪原画原样复制，零二次有损压缩！
            shutil.copy2(src_file, out_file)
        total_out += out_file.stat().st_size
        count += 1

    # 2. 基于真实 Fufu/assets/paper/ribbon.png 旋转生成横向燕尾布搭扣（四色）
    paper_dir = OUT_ASSETS / "paper"
    paper_dir.mkdir(parents=True, exist_ok=True)
    ribbon_src = Image.open(SRC_ASSETS / "paper" / "ribbon.png").convert("RGBA")
    # 顺时针旋转 90 度：燕尾缺口朝左，圆角平端朝右（正好契合「选角色 ›」布搭扣）
    ribbon_h = ribbon_src.rotate(-90, expand=True)
    clasp_tints = {
        "sakura": ((240, 126, 152), 0.92),
        "cocoa": ((156, 98, 62), 0.94),
        "midnight": ((152, 82, 92), 0.94),
        "sea": ((104, 150, 206), 0.92),
    }
    for tname, (rgb_t, st) in clasp_tints.items():
        tinted = tint_fabric(ribbon_h, rgb_t, strength=st, contrast=1.10)
        out_f = paper_dir / f"clasp-ribbon-{tname}.webp"
        tinted.save(out_f, "WEBP", quality=92, method=6)
        total_out += out_f.stat().st_size
        count += 1

    # 3. 基于真实 Fufu/assets/paper/torn.png 生成粉/暗色撕边「最近的聊天」纸条
    torn_src = Image.open(SRC_ASSETS / "paper" / "torn.png").convert("RGBA")
    torn_tints = {
        "sakura": ((253, 204, 216), 0.85),
        "cocoa": ((74, 62, 54), 0.94),
        "midnight": ((60, 72, 102), 0.94),
        "sea": ((204, 226, 252), 0.85),
    }
    for tname, (rgb_t, st) in torn_tints.items():
        tinted = tint_fabric(torn_src, rgb_t, strength=st, contrast=1.06)
        out_f = paper_dir / f"torn-{tname}.webp"
        tinted.save(out_f, "WEBP", quality=92, method=6)
        total_out += out_f.stat().st_size
        count += 1

    # 4. 基于真实 Fufu/assets/paper/patch.png 生成深色系缝线布贴胶囊（浅色直接用原版 patch.webp）
    patch_src = Image.open(SRC_ASSETS / "paper" / "patch.png").convert("RGBA")
    for tname, (rgb_t, st) in {
        "cocoa": ((52, 44, 39), 0.95),
        "midnight": ((42, 54, 80), 0.95),
    }.items():
        tinted = tint_fabric(patch_src, rgb_t, strength=st, contrast=1.05)
        out_f = paper_dir / f"patch-{tname}.webp"
        tinted.save(out_f, "WEBP", quality=92, method=6)
        total_out += out_f.stat().st_size
        count += 1

    # 验证全部 WebP 完整可解码
    for wp in sorted(OUT_ASSETS.rglob("*.webp")):
        with Image.open(wp) as check:
            check.verify()

    print(f"Prepared {count} HD WebP assets: {total_out / 1024:.1f} KB total")
    for sub in sorted(OUT_ASSETS.iterdir()):
        if sub.is_dir():
            sub_files = list(sub.glob("*.webp"))
            sub_kb = sum(f.stat().st_size for f in sub_files) / 1024
            print(f"  assets/{sub.name:10s}: {len(sub_files):2d} files, {sub_kb:6.1f} KB")


if __name__ == "__main__":
    main()
