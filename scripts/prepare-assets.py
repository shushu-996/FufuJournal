import shutil
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC_ASSETS = ROOT / "Fufu" / "assets"
SRC_ORIGINAL = ROOT / "Fufu" / "original"
OUT_ASSETS = ROOT / "assets"

CATEGORY_MAX = {
    "nav": 160,
    "face": 180,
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


def tint_fabric(img_rgba: Image.Image, rgb_tint: tuple[int, int, int], strength: float = 0.85, contrast: float = 1.08) -> Image.Image:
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


def colorize_ribbon_keep_light_stitch(
    img_rgba: Image.Image,
    base_rgb: tuple[int, int, int],
    stitch_rgb: tuple[int, int, int] = (255, 246, 244),
) -> Image.Image:
    """Colorize cream stitched ribbon into rich fabric while turning its stitched dashes crisp light cream-white."""
    im = img_rgba.convert("RGBA")
    w, h = im.size
    src = im.load()
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    dst = out.load()
    br, bg, bb = base_rgb
    sr, sg, sb = stitch_rgb
    for y in range(h):
        for x in range(w):
            r, g, b, a = src[x, y]
            if a < 10:
                continue
            # Luminance of original cream ribbon: fabric ~220-245, dark stitched dashes ~130-185
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            if lum < 192:
                # Stitched dash / inner seam -> crisp light thread color
                t = max(0.0, min(1.0, (192 - lum) / 55.0))
                nr = int(br * (1 - t * 0.72) + sr * (t * 0.72))
                ng = int(bg * (1 - t * 0.72) + sg * (t * 0.72))
                nb = int(bb * (1 - t * 0.72) + sb * (t * 0.72))
            else:
                # Woven fabric grain around 225 -> keep subtle natural weave brightness
                grain = (lum - 226) / 140.0
                nr = max(0, min(255, int(br * (1.0 + grain * 0.45))))
                ng = max(0, min(255, int(bg * (1.0 + grain * 0.45))))
                nb = max(0, min(255, int(bb * (1.0 + grain * 0.45))))
            dst[x, y] = (nr, ng, nb, a)
    return out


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
            elif category in ("nav", "face"):
                # 顶栏 9 枚贴纸 + 第 8 格芙芙：真正加上清晰实心的奶白色模切贴纸白边！
                img = img.convert("RGBA")
                img = resize_contain(img, max_dim)
                img = ImageEnhance.Sharpness(img).enhance(1.15)
                bpx = 7 if category == "nav" else 8
                img = add_diecut_sticker_border(img, border_px=bpx, border_color=(255, 252, 249, 255))
                quality = 93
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
            v5_src = ROOT.parent / "芙芙手账素材-v5" / f"{name}.webp"
            best_src = v5_src if (v5_src.exists() and v5_src.stat().st_size > src_file.stat().st_size) else src_file
            im = Image.open(best_src).convert("RGBA")
            im = ImageEnhance.Sharpness(im).enhance(1.18)
            sticker = add_diecut_sticker_border(im, border_px=5, border_color=(255, 251, 247, 255))
            sticker.save(out_file, "WEBP", quality=95, method=6)
        else:
            shutil.copy2(src_file, out_file)
        total_out += out_file.stat().st_size
        count += 1

    # 旋转真实 ribbon.png 并裁去透明白边，生成饱满横向燕尾布搭扣（保留清脆浅白缝线）
    paper_dir = OUT_ASSETS / "paper"
    paper_dir.mkdir(parents=True, exist_ok=True)
    ribbon_src = Image.open(SRC_ASSETS / "paper" / "ribbon.png").convert("RGBA")
    ribbon_h = ribbon_src.rotate(-90, expand=True)
    rb_box = ribbon_h.getbbox()
    if rb_box:
        ribbon_h = ribbon_h.crop(rb_box)
    clasp_palettes = {
        "sakura": ((236, 114, 144), (255, 245, 246)),
        "cocoa": ((142, 86, 52), (244, 224, 194)),
        "midnight": ((142, 74, 86), (246, 228, 204)),
        "sea": ((96, 142, 200), (242, 248, 255)),
    }
    for tname, (base_c, stitch_c) in clasp_palettes.items():
        colored = colorize_ribbon_keep_light_stitch(ribbon_h, base_c, stitch_c)
        out_f = paper_dir / f"clasp-ribbon-{tname}.webp"
        colored.save(out_f, "WEBP", quality=94, method=6)
        total_out += out_f.stat().st_size
        count += 1

    # 真实 torn.png 生成柔和粉/暗色「最近的聊天」手撕纸条
    torn_src = Image.open(SRC_ASSETS / "paper" / "torn.png").convert("RGBA")
    torn_tints = {
        "sakura": ((254, 212, 222), 0.78),
        "cocoa": ((74, 62, 54), 0.94),
        "midnight": ((58, 70, 98), 0.94),
        "sea": ((210, 230, 252), 0.80),
    }
    for tname, (rgb_t, st) in torn_tints.items():
        tinted = tint_fabric(torn_src, rgb_t, strength=st, contrast=1.04)
        out_f = paper_dir / f"torn-{tname}.webp"
        tinted.save(out_f, "WEBP", quality=92, method=6)
        total_out += out_f.stat().st_size
        count += 1

    # 清洁柔和暖奶油布贴胶囊（裁掉透明白边 + 暖奶油调色，告别灰白扁薄）
    patch_src = Image.open(SRC_ASSETS / "paper" / "patch.png").convert("RGBA")
    pb_box = patch_src.getbbox()
    if pb_box:
        patch_src = patch_src.crop(pb_box)
    patch_light = tint_fabric(patch_src, (255, 244, 234), strength=0.45, contrast=1.02)
    patch_light_rgb = ImageEnhance.Brightness(patch_light.convert("RGB")).enhance(1.06)
    patch_light_out = patch_light_rgb.convert("RGBA")
    patch_light_out.putalpha(patch_src.getchannel("A"))
    patch_light_out.save(paper_dir / "patch-light.webp", "WEBP", quality=93, method=6)
    total_out += (paper_dir / "patch-light.webp").stat().st_size
    count += 1

    for tname, (rgb_t, st) in {
        "cocoa": ((50, 42, 37), 0.95),
        "midnight": ((40, 52, 78), 0.95),
    }.items():
        tinted = tint_fabric(patch_src, rgb_t, strength=st, contrast=1.05)
        out_f = paper_dir / f"patch-{tname}.webp"
        tinted.save(out_f, "WEBP", quality=92, method=6)
        total_out += out_f.stat().st_size
        count += 1

    for wp in sorted(OUT_ASSETS.rglob("*.webp")):
        with Image.open(wp) as check:
            check.verify()

    print(f"Prepared {count} HD sticker WebP assets: {total_out / 1024:.1f} KB total")


if __name__ == "__main__":
    main()
