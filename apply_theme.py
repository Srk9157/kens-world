from pathlib import Path

root = Path(__file__).resolve().parent
layout = root / 'app' / 'layout.tsx'
css = root / 'app' / 'globals.css'
component_src = root / 'app' / 'components' / 'theme-toggle.tsx'
css_src = root / 'theme.css'

if not layout.is_file() or not css.is_file():
    raise SystemExit('ERROR: Put apply_theme.py and theme.css in the repository root next to package.json, and copy app/components/theme-toggle.tsx into app/components first.')
text = layout.read_text(encoding='utf-8')
if "import ThemeToggle from '@/app/components/theme-toggle';" not in text:
    anchor = "import { Analytics } from '@vercel/analytics/next';"
    if anchor not in text:
        raise SystemExit('ERROR: layout.tsx does not match the expected current version. No files changed.')
    text = text.replace(anchor, anchor + "\nimport ThemeToggle from '@/app/components/theme-toggle';", 1)
if '<ThemeToggle />' not in text:
    marker = '</nav>'
    if marker not in text:
        raise SystemExit('ERROR: Missing nav element. No files changed.')
    text = text.replace(marker, '  <ThemeToggle />\n' + marker, 1)
style = css.read_text(encoding='utf-8')
new_style = css_src.read_text(encoding='utf-8')
if '/* V6.2 — light theme override' not in style:
    style += '\n' + new_style
layout.with_suffix('.tsx.before-v6-theme.bak').write_text(layout.read_text(encoding='utf-8'), encoding='utf-8')
css.with_suffix('.css.before-v6-theme.bak').write_text(css.read_text(encoding='utf-8'), encoding='utf-8')
layout.write_text(text,encoding='utf-8')
css.write_text(style,encoding='utf-8')
print('Theme installed. Review app/layout.tsx, app/globals.css, app/components/theme-toggle.tsx. Do NOT commit backup .bak files.')
