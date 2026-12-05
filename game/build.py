#!/usr/bin/env python3
"""Bundle the game into one self-contained HTML file: dist/index.html (used by the web build and the Android app)."""
from pathlib import Path
root = Path(__file__).resolve().parent
src = root / 'src'
html = (src / 'shell.html').read_text(encoding='utf-8')
html = html.replace('/*SIM*/', (src / 'sim.js').read_text(encoding='utf-8')).replace('/*UI*/', (src / 'ui.js').read_text(encoding='utf-8'))
out = root.parent / 'dist' / 'index.html'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(html, encoding='utf-8')
print(f'wrote {out} ({len(html):,} bytes)')
