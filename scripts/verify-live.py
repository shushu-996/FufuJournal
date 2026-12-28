import json
import sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
TRIAL_JSON = ROOT / "芙芙的手账-双端试读.json"
ORIG_SCREENS = {
    "sakura": ROOT / "Fufu3" / "screens" / "01-樱粉欢迎.png",
    "cocoa": ROOT / "Fufu3" / "screens" / "02-暖黑欢迎.png",
    "midnight": ROOT / "Fufu3" / "screens" / "03-午夜蓝欢迎.png",
}
OUT_DIR = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "scratch"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def make_side_by_side(orig_path: Path, live_path: Path, out_path: Path):
    orig = Image.open(orig_path).convert("RGB")
    live = Image.open(live_path).convert("RGB")
    # Match live height (1688px @ 2x) while preserving original aspect ratio
    th = live.height
    tw = round(orig.width * th / orig.height)
    orig_r = orig.resize((tw, th), Image.Resampling.LANCZOS)
    gap = 12
    canvas = Image.new("RGB", (tw + gap + live.width, th), (30, 30, 30))
    canvas.paste(orig_r, (0, 0))
    canvas.paste(live, (tw + gap, 0))
    canvas.save(out_path)


def make_zoom_crops(orig_path: Path, live_path: Path, out_dir: Path):
    """Save 4 zoomed-in side-by-side detail strips (topbar, book-spine+buttons, pocket+clasp, composer)."""
    orig = Image.open(orig_path).convert("RGB")
    live = Image.open(live_path).convert("RGB")
    th = live.height
    tw = round(orig.width * th / orig.height)
    orig_r = orig.resize((tw, th), Image.Resampling.LANCZOS)
    strips = [
        ("crop-1-topbar.png", 0.0, 0.11),
        ("crop-2-pocket-clasp.png", 0.56, 0.90),
        ("crop-3-composer.png", 0.89, 1.00),
    ]
    for fname, y0, y1 in strips:
        a = orig_r.crop((0, int(th * y0), tw, int(th * y1)))
        b = live.crop((0, int(th * y0), live.width, int(th * y1)))
        gap = 10
        c = Image.new("RGB", (a.width + gap + b.width, a.height), (25, 25, 25))
        c.paste(a, (0, 0))
        c.paste(b, (a.width + gap, 0))
        c.save(out_dir / fname)


def main():
    script_data = json.loads(TRIAL_JSON.read_text(encoding="utf-8"))
    content = script_data["content"]
    marker = "\n// 芙芙的手账 · 小魔棒控制面板"
    core_code = content[: content.index(marker)]

    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(headless=True, channel="chrome")
        except Exception:
            browser = p.chromium.launch(headless=True, channel="msedge")
        context = browser.new_context(
            viewport={"width": 361, "height": 844},
            device_scale_factor=2,
            is_mobile=True,
            has_touch=True,
        )
        page = context.new_page()
        page.goto("http://127.0.0.1:8000/", wait_until="networkidle", timeout=30000)
        page.wait_for_selector("#chat > .welcomePanel", timeout=20000)
        page.wait_for_timeout(1200)

        page.evaluate(
            """(coreCode) => {
                document.querySelectorAll('#fufu-theme-style, #fufu-composer-cat, #fufu-welcome-hero, #fufu-all-chats-btn, #fufu-welcome-pocket, #fufu-welcome-clasp').forEach(el => el.remove());
                document.documentElement.classList.remove('fufu-native', 'fufu-welcome-open');
                const fn = new Function(coreCode + '\\nwindow.__fufuTestStart = startFufuTheme;');
                fn();
                window.__fufuAbort = new AbortController();
                window.__fufuTestStart(window.__fufuAbort.signal, { theme: 'sakura', welcomeArt: 'walk' });
            }""",
            core_code,
        )
        page.wait_for_timeout(400)

        for theme in ["sakura", "cocoa", "midnight"]:
            page.evaluate(
                """(t) => {
                    document.dispatchEvent(new CustomEvent('fufu-prefs-change', { detail: { theme: t, welcomeArt: 'walk' } }));
                }""",
                theme,
            )
            page.wait_for_timeout(250)
            out_path = OUT_DIR / f"live-welcome-{theme}.png"
            page.screenshot(path=str(out_path))
            make_side_by_side(ORIG_SCREENS[theme], out_path, OUT_DIR / f"sbs-{theme}.png")
            if theme == "sakura":
                make_zoom_crops(ORIG_SCREENS[theme], out_path, OUT_DIR)
            metrics = page.evaluate(
                """() => {
                    const bar = document.getElementById('top-bar');
                    const holder = document.getElementById('top-settings-holder');
                    const form = document.getElementById('send_form');
                    const sheld = document.getElementById('sheld');
                    const wp = document.querySelector('#chat > .welcomePanel');
                    const fr = form.getBoundingClientRect();
                    const wr = wp.getBoundingClientRect();
                    const iconsHit = [...holder.querySelectorAll('.drawer-icon')].filter(el => {
                        const r = el.getBoundingClientRect();
                        const topEl = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2);
                        return el.contains(topEl) || topEl === el;
                    }).length;
                    return {
                        holderBg: getComputedStyle(holder).backgroundColor,
                        sheldBg: getComputedStyle(sheld).backgroundColor,
                        formH: Math.round(fr.height),
                        wpH: Math.round(wr.height),
                        iconsHit,
                        overflow: document.getElementById('chat').scrollHeight - document.getElementById('chat').clientHeight,
                    };
                }"""
            )
            print(f"[{theme}] {metrics}")

        browser.close()


if __name__ == "__main__":
    main()
