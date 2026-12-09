"""Apply the Quiz Master Pro teal design system (tokens + shared components)."""
import os, re, sys
ROOT = sys.argv[1]; SRC = os.path.join(ROOT, 'src')
def rd(p):
    raw = open(p, encoding='utf-8', newline='').read(); return raw.replace('\r\n', '\n'), '\r\n' in raw
def wr(p, s, crlf):
    open(p, 'w', encoding='utf-8', newline='').write(s.replace('\n', '\r\n') if crlf else s)
def sub(rel, pairs, must=True):
    p = os.path.join(ROOT, rel); s, crlf = rd(p)
    for a, b in pairs:
        if a not in s:
            if must and b not in s: print('MISSING', rel, a[:60])
            continue
        s = s.replace(a, b)
    wr(p, s, crlf)

T = {
 '--color-primary': '#0B6E63', '--color-primary-hover': '#084F47', '--color-primary-light': '#F1F8F6',
 '--color-primary-soft': '#E3F2EF', '--color-primary-deep': '#084F47',
 '--color-secondary': '#14202B', '--color-info': '#0B6E63', '--color-info-soft': '#E3F2EF',
 '--color-primary-grad-1': '#E3F2EF', '--color-primary-grad-2': '#A9D3CC', '--color-primary-grad-3': '#3FBFAE',
 '--color-bg-page': '#F5F7F9', '--color-bg-card': '#FFFFFF', '--color-bg-subtle': '#EEF1F4', '--color-bg-soft': '#F5F7F9',
 '--color-bg-muted': '#F5F7F9', '--color-bg-muted-2': '#EEF1F4', '--color-bg-hover': '#F5F7F9',
 '--color-text-primary': '#14202B', '--color-text-secondary': '#5B6776', '--color-text-muted': '#7C8794',
 '--color-text-subtle': '#5B6776', '--color-ink': '#14202B',
 '--color-border': '#E1E5EB', '--color-border-soft': '#EEF1F4', '--color-border-muted': '#C5CCD5', '--color-border-subtle': '#EEF1F4',
 '--color-accent-yellow': '#9A5B00', '--color-accent-green': '#0B6E63', '--color-accent-orange': '#9A5B00',
 '--color-accent-pink': '#B23A1D', '--color-accent-purple': '#0B6E63',
 '--color-success': '#0B6E63', '--color-success-soft': '#E3F2EF',
 '--color-warning': '#9A5B00', '--color-warning-soft': '#FFF4DC',
 '--color-danger': '#B23A1D', '--color-danger-soft': '#FCEBE6',
 '--color-block-blue': '#FFFFFF', '--color-block-red': '#FFFFFF', '--color-block-green': '#FFFFFF', '--color-block-amber': '#FFFFFF',
 '--color-block-purple': '#FFFFFF', '--color-block-cream': '#FFFFFF', '--color-block-mint': '#FFFFFF', '--color-block-sky': '#FFFFFF',
 '--color-block-black': '#14202B', '--color-grid-dot': 'transparent',
 '--color-overlay': 'rgba(20, 32, 43, 0.55)', '--color-scrollbar-thumb': '#C5CCD5', '--color-scrollbar-thumb-hover': '#7C8794',
 '--shadow-brutal-xs': 'none', '--shadow-brutal-sm': 'none', '--shadow-brutal': 'none',
 '--shadow-brutal-lg': '0 12px 32px rgba(20, 32, 43, 0.12)',
 '--radius-sm': '8px', '--radius-md': '10px', '--radius-lg': '12px', '--radius-xl': '12px', '--radius-card': '12px', '--radius-btn': '10px',
}
for i in range(1, 9): T[f'--color-avatar-{i}'] = '#E3F2EF'
p = os.path.join(SRC, 'index.css'); css, crlf = rd(p)
for k, v in T.items():
    css, c = re.subn(r'(\n\s*' + re.escape(k) + r':)\s*[^;]+;', r'\1 ' + v + ';', css, count=1)
    if not c: print('token not found', k)
extra = '''
/* ═══ Quiz Master Pro design system ═══════════════════════════════════
   Teal brand on a cool grey ground. Space Grotesk for headings and big
   numbers, Inter for everything else. Cards are white with a 1px line and
   12px corners; no shadows. */
:root {
    --color-teal-bright: #3FBFAE;
    --color-mint-line: #A9D3CC;
    --color-slate: #3D4957;
    --color-amber-text: #6B4000;
    --color-amber-line: #EBCF8F;
    --color-red-text: #8A2A12;
    --color-red-line: #E3B5A8;
    --font-display: 'Space Grotesk', system-ui, sans-serif;
}
body { font-size: 14px; line-height: 1.45; background-image: none; }
h1, h2, h3, .font-display { font-family: var(--font-display); font-weight: 600; letter-spacing: -0.01em; }
a { color: var(--color-primary); }
a:hover { color: var(--color-primary-hover); }
.box-card { border-radius: 12px !important; box-shadow: none !important; }
.box-tile { border-radius: 10px !important; }
.box-card.qm-tile:hover:not(:disabled) { box-shadow: none !important; border-color: var(--color-border-muted) !important; }
input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="file"]):focus,
select:focus, textarea:focus { box-shadow: 0 0 0 3px var(--color-primary-soft) !important; }
'''
if 'Quiz Master Pro design system' not in css: css += extra
wr(p, css, crlf)

sub('index.html', [
 ('family=Inter:wght@400;500;600;700;800&display=swap', 'family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600&display=swap'),
 ('<title>frontend</title>', '<title>Quiz Master Pro</title>')])
sub('tailwind.config.cjs', [
 ("        sans: ['Inter', 'system-ui', 'sans-serif'],\n", "        sans: ['Inter', 'system-ui', 'sans-serif'],\n        display: ['Space Grotesk', 'system-ui', 'sans-serif'],\n"),
 ("fontWeight: { extrabold: '700', black: '700' },", "fontWeight: { extrabold: '600', black: '600' },")])

# Button: flat teal, 10px corners, 44px default height
bp = os.path.join(SRC, 'components/common/Button.jsx'); s, crlf = rd(bp)
a = s.index('const variantClasses = {'); b = s.index('};', a) + 2
QUIET = 'bg-[var(--color-bg-card)] text-[var(--color-text-primary)] border border-[var(--color-border-muted)] hover:bg-[var(--color-bg-muted)]'
s = s[:a] + f"""const variantClasses = {{
    primary:
        'bg-[var(--color-primary)] text-[var(--color-text-inverse)] border border-transparent hover:bg-[var(--color-primary-hover)]',
    secondary:
        '{QUIET}',
    danger:
        'bg-[var(--color-danger)] text-[var(--color-text-inverse)] border border-transparent hover:brightness-95',
    ghost:
        'bg-transparent text-[var(--color-text-primary)] border border-transparent hover:bg-[var(--color-bg-subtle)]',
    outline:
        '{QUIET}',
}};""" + s[b:]
s = re.sub(r"sm: 'text-xs px-3 py-1\.5 h-8 gap-1\.5'", "sm: 'text-[13px] px-3.5 h-9 gap-1.5'", s)
s = re.sub(r"md: 'text-sm px-4 py-2 h-10 gap-2'", "md: 'text-sm px-5 h-11 gap-2'", s)
s = s.replace('font-semibold rounded-lg', 'font-semibold rounded-[10px]').replace('font-semibold rounded-full', 'font-semibold rounded-[10px]')
wr(bp, s, crlf)

# Badge: 8px chips in the palette's tints
bg = os.path.join(SRC, 'components/common/Badge.jsx'); s, crlf = rd(bg)
a = s.index('const variantClasses = {'); b = s.index('};', a) + 2
s = s[:a] + """const variantClasses = {
    primary: 'bg-[var(--color-primary-soft)] text-[var(--color-primary-hover)] border-transparent',
    success: 'bg-[var(--color-primary-soft)] text-[var(--color-primary-hover)] border-transparent',
    warning: 'bg-[var(--color-warning-soft)] text-[var(--color-amber-text)] border-transparent',
    danger: 'bg-[var(--color-danger-soft)] text-[var(--color-red-text)] border-transparent',
    info: 'bg-[var(--color-bg-subtle)] text-[var(--color-slate)] border-transparent',
    default: 'bg-[var(--color-bg-subtle)] text-[var(--color-slate)] border-transparent',
};""" + s[b:]
s = s.replace("sm: 'text-xs px-2 py-0.5'", "sm: 'text-xs px-2 py-1'").replace("md: 'text-xs px-2.5 py-1'", "md: 'text-xs px-2.5 py-1.5'")
s = s.replace('rounded-full border font-medium leading-none', 'rounded-lg border font-semibold leading-none')
wr(bg, s, crlf)

sub('src/components/ui/Avatar.jsx', [('rounded-full text-[var(--color-text-inverse)] font-semibold', 'rounded-full text-[var(--color-primary)] font-semibold')])
sub('src/components/common/NotificationBell.jsx', [
 ("background: open ? 'var(--color-primary-light)' : 'transparent',", "background: open ? 'var(--color-primary-soft)' : 'var(--color-bg-card)',"),
 ("        width: 40,\n        height: 40,\n        border: 'none',\n        borderRadius: 'var(--radius-lg)',\n        color: 'var(--color-text-secondary)',",
  "        width: 44,\n        height: 44,\n        border: '1px solid var(--color-border)',\n        borderRadius: 10,\n        color: 'var(--color-text-primary)',"),
 ("        top: 2,\n        right: 2,\n        minWidth: 18,\n        height: 18,", "        top: -6,\n        right: -6,\n        minWidth: 20,\n        height: 20,\n        padding: '0 5px',")])
print('done')
