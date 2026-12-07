"""V6.5 additive dashboard installer. Run from the kens-world repository root."""
from pathlib import Path
import shutil
import sys
import re

root = Path.cwd()
bundle = Path(__file__).resolve().parent
studio = root / 'app/admin/studio.tsx'
targets = [
    ('app/admin/dashboard/page.tsx', bundle / 'app/admin/dashboard/page.tsx'),
    ('app/admin/dashboard/dashboard.module.css', bundle / 'app/admin/dashboard/dashboard.module.css'),
]
if not (root / 'package.json').is_file() or not studio.is_file():
    sys.exit('ERROR: Run from the repository root (the folder containing package.json). No files changed.')

original = studio.read_text(encoding='utf-8')
if 'href="/admin/dashboard"' in original:
    sys.exit('Dashboard link is already present. No files changed. Verify whether V6.5 is already installed.')

# Anchor on the tab container, not on the exact wording of any navigation link.
# The prior installer was too strict about the text of the Comment Moderation link.
if not (root / 'app/admin/comments/page.tsx').is_file():
    sys.exit('ERROR: V6.4 comments route is missing locally. Switch to main, pull origin/main, and create a new upgrade branch. No files changed.')
pattern = re.compile(r'^(?P<indent>[ \t]*)<div className="studio-tabs"[^>]*>[ \t]*$', re.MULTILINE)
anchors = list(pattern.finditer(original))
if len(anchors) != 1:
    sys.exit(f'ERROR: Expected one Writing Studio tab container, found {len(anchors)}. No files changed.')

for relative, source in targets:
    dest = root / relative
    if not source.is_file():
        sys.exit(f'ERROR: The installer package is incomplete: {relative}. No files changed.')
    if dest.exists():
        sys.exit(f'ERROR: {relative} already exists. No files changed; do not overwrite it.')

match = anchors[0]
link = match.group('indent') + '  <a href="/admin/dashboard" className="button">Dashboard ↗</a>'
revised = original[:match.end()] + '\n' + link + original[match.end():]
backup = studio.with_name('studio.tsx.v65-backup')
shutil.copy2(studio, backup)
for relative, source in targets:
    dest = root / relative
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, dest)
studio.write_text(revised, encoding='utf-8')
print('V6.5 dashboard installed successfully. Modified app/admin/studio.tsx; created dashboard/page.tsx and dashboard.module.css.')
print('Do not commit the .v65-backup file or the v65 installer folder.')
