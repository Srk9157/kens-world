from pathlib import Path
import shutil, sys
root = Path.cwd()
base = Path(__file__).resolve().parent.parent
existing = root / 'app/admin/dashboard/page.tsx'
insight = root / 'app/admin/insights/page.tsx'
css = root / 'app/admin/insights/insights.module.css'
source = base / 'upgrade-files/app/admin/insights'
if not (root / 'package.json').is_file() or not existing.is_file():
    sys.exit('ERROR: Open PowerShell in the ken\'s-world repository root, beside package.json. No changes made.')
old = existing.read_text(encoding='utf-8')
marker = '          <Link href="/admin/messages">Inbox ↗</Link>'
new_link = '          <Link href="/admin/insights">Engagement insights ↗</Link>'
if new_link in old or insight.exists() or css.exists():
    sys.exit('ERROR: V6.6 may already be installed or partially installed. No changes made.')
if old.count(marker) != 1:
    sys.exit(f'ERROR: Dashboard navigation is different (expected one Inbox link; found {old.count(marker)}). No changes made.')
if not all((source / file).is_file() for file in ('page.tsx','insights.module.css')):
    sys.exit('ERROR: Missing upgrade files. Copy the entire v66-upgrade folder, not only the installer. No changes made.')
# Validate inputs before writing anything; leave old dashboard content untouched apart from one link.
insight.parent.mkdir(parents=True,exist_ok=True)
shutil.copy2(source/'page.tsx', insight)
shutil.copy2(source/'insights.module.css', css)
existing.write_text(old.replace(marker, marker+'\n'+new_link, 1), encoding='utf-8')
print('V6.6 installed. Commit ONLY these three website files:')
print('  app/admin/dashboard/page.tsx')
print('  app/admin/insights/page.tsx')
print('  app/admin/insights/insights.module.css')
print('Do not commit the v66 installer or upgrade-files folders.')
