"""Safely install contact routes and add two links. Run at repository root.
Will NOT overwrite existing new pages, and requires exact known anchors for patches.
"""
from pathlib import Path
import shutil

root = Path.cwd()
source = Path(__file__).resolve().parents[1]
assert (root / 'package.json').exists() and (root / 'app/layout.tsx').exists(), 'Run from the ken\'s-world repository root.'

files = [
  'app/contact/page.tsx', 'app/contact/contact-form.tsx', 'app/contact/contact.module.css',
  'app/api/contact/route.ts', 'app/admin/messages/page.tsx',
  'app/admin/messages/inbox.tsx', 'app/admin/messages/inbox.module.css',
]
for file in files:
    destination = root / file
    if destination.exists():
        raise SystemExit(f'Stopped: {file} already exists; do not overwrite manually modified files.')

layout = root / 'app/layout.tsx'
studio = root / 'app/admin/studio.tsx'
css = root / 'app/globals.css'
layout_text = layout.read_text(encoding='utf-8')
studio_text = studio.read_text(encoding='utf-8')
css_text = css.read_text(encoding='utf-8')
nav_anchor = '<Link href="/projects">Projects</Link>'
if layout_text.count(nav_anchor) != 1:
    raise SystemExit('Stopped: Projects navigation not found exactly once. Review layout.tsx manually.')
if '<Link href="/contact">Contact</Link>' in layout_text or 'Contact Inbox ↗' in studio_text:
    raise SystemExit('Stopped: Contact may already be installed. Avoid duplicate links.')
studio_anchor = '<a href="/admin/projects" className="button">'
if studio_text.count(studio_anchor) != 1:
    raise SystemExit('Stopped: Projects Studio link not found exactly once. Review studio.tsx manually.')

# Keep the active branch's layout/styles; only add links and mobile fixes.
layout_new = layout_text.replace(nav_anchor, nav_anchor + '\n  <Link href="/contact">Contact</Link>', 1)
studio_new = studio_text.replace(studio_anchor, '<a href="/admin/messages" className="button">Contact Inbox ↗</a>\n              ' + studio_anchor, 1)
css_addition = '''\n/* V6.2 Contact: allow the important navigation links on phones. */\n@media (max-width: 700px) {\n  .top { height: auto; min-height: 70px; flex-wrap: wrap; gap: 12px; padding-top: 12px; padding-bottom: 12px; }\n  .top nav { width: 100%; display: flex; flex-wrap: wrap; gap: 11px; padding-bottom: 5px; }\n  .top nav a:nth-child(2), .top nav a:nth-child(3) { display: inline-flex; }\n}\n'''

for file in files:
    target = root / file
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source / file, target)
layout.write_text(layout_new, encoding='utf-8')
studio.write_text(studio_new, encoding='utf-8')
css.write_text(css_text + css_addition, encoding='utf-8')
print('Installed V6.2 Contact files and navigation changes.')
print('Review changes in GitHub Desktop before committing: app/layout.tsx, app/admin/studio.tsx, app/globals.css and 7 new files.')
