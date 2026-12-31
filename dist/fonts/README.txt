芙芙的手账 · 可选网页分片包
这份备用包不需要导入酒馆。试读版自带离线字体。
如需托管，保持目录结构和许可文件，网页引入 fonts.css，使用 FufuChill（寒蝉全圆体）、FufuMai（麦穗圆）或 FufuLetter（手札楷）。跨站使用需配置字体跨域响应。请勿将 CSS 链接填入单文件字体导入框。
分片只覆盖与离线版相同的常用字，缺字由系统字体补充。
# 手账正文字体

- 寒蝉全圆体（FufuChill）来自星港试阅字库的 Chill.ttf（ChillRoundF Regular）。见 [SIL OFL](Chill-OFL.txt)。
- 手札楷（FufuLetter）来自 LXGW WenKai Lite Regular。见 [SIL OFL](LxgwWenKai-Lite-OFL.txt)。
- 麦穗圆（FufuMai）来自 KN Maiyuan Regular，保留原字重。见 [SIL OFL](Mai-OFL.txt)。

这三款为改名后的常用字子集，缺字回退到系统字体。用 scripts/prepare-reading-fonts.py 从工作区原件生成。build.cjs 将字库、版权及许可随两个 JSON 分发。用户导入的字体不参与构建。
