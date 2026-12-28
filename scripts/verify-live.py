import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
TRIAL_JSON = ROOT / "芙芙的手账-双端试读.json"
OUT_DIR = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "scratch"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def main():
    script_data = json.loads(TRIAL_JSON.read_text(encoding="utf-8"))
    content = script_data["content"]
    # Extract FUFU_CSS and startFufuTheme from the trial script
    marker = "\n// 芙芙的手账 · 小魔棒控制面板"
    idx = content.index(marker)
    core_code = content[:idx]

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

        # Cleanly remove any old mounted fufu styles/nodes in this preview tab only (never saves settings)
        page.evaluate(
            """(coreCode) => {
                document.querySelectorAll('#fufu-theme-style, #fufu-composer-cat, #fufu-welcome-hero, #fufu-all-chats-btn, #fufu-welcome-pocket, #fufu-welcome-clasp').forEach(el => el.remove());
                document.documentElement.classList.remove('fufu-native', 'fufu-welcome-open');
                // Run new core code in-page with parent === window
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
            # Check topbar icons visibility & non-occlusion
            metrics = page.evaluate(
                """() => {
                    const bar = document.getElementById('top-bar');
                    const holder = document.getElementById('top-settings-holder');
                    const icons = [...holder.querySelectorAll('.drawer-icon')].map(el => {
                        const r = el.getBoundingClientRect();
                        const topEl = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                        return { id: el.id || el.className.split(' ').slice(0,3).join('.'), w: Math.round(r.width), h: Math.round(r.height), hitSelf: el.contains(topEl) || topEl === el };
                    });
                    const wp = document.querySelector('#chat > .welcomePanel');
                    const wpRect = wp ? wp.getBoundingClientRect() : null;
                    const chat = document.getElementById('chat');
                    return {
                        barZ: getComputedStyle(bar).zIndex,
                        holderZ: getComputedStyle(holder).zIndex,
                        iconsHitCount: icons.filter(i => i.hitSelf).length,
                        iconsTotal: icons.length,
                        wpBox: wpRect ? { x: Math.round(wpRect.x), y: Math.round(wpRect.y), w: Math.round(wpRect.width), h: Math.round(wpRect.height) } : null,
                        chatScrollOverflow: chat.scrollHeight - chat.clientHeight,
                    };
                }"""
            )
            print(f"[{theme}] saved {out_path.name} | {metrics}")

        browser.close()


if __name__ == "__main__":
    main()
