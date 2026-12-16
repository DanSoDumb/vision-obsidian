#!/bin/zsh
# Joins src/*.js (in file-name order) into plugin/main.js, the one file Obsidian loads.
# Edit the files in src/, never plugin/main.js: a hand edit there is refused rather than overwritten.
set -e
cd "${0:A:h}/.."
mkdir -p dist
cat src/*.js > dist/main.new.js
node --check dist/main.new.js
STAMP=dist/.built-sha
if [ -e plugin/main.js ] && ! cmp -s dist/main.new.js plugin/main.js; then
  current=$(shasum -a 256 plugin/main.js | cut -d' ' -f1)
  if [ ! -e $STAMP ] || [ "$(cat $STAMP)" != "$current" ]; then
    git diff --quiet -- plugin/main.js 2>/dev/null || { echo "plugin/main.js was edited by hand: move the change into src/ first."; rm dist/main.new.js; exit 1; }
  fi
fi
mv dist/main.new.js plugin/main.js
shasum -a 256 plugin/main.js | cut -d' ' -f1 > $STAMP

# ---- Vision (id vision-journal), locked to its look. True Journal itself is the frozen 0.99.1 release, installed by hand, not built here ----
rm -rf dist/classic dist/vision
mkdir -p dist/vision
# Fonts and firm/platform icons are embedded into dist/vision/main.js below so Obsidian Community Plugin installs
# (which download ONLY main.js, manifest.json, and styles.css) have full typography and logos without subdirs.
# Classic-only assets (art/cert, art/card, art/rank, sounds) are excluded from Vision's build.
rsync -a --exclude data.json --exclude .DS_Store --exclude '* [0-9]*.*' \
  --exclude 'README.md' --exclude 'fonts' --exclude 'sounds' \
  --exclude 'art/cert' --exclude 'art/card' --exclude 'art/rank' \
  --exclude 'art/firm' --exclude 'art/platform' --exclude 'art/art.json' \
  plugin/ dist/vision/
# Backgrounds that ship: the ten in WALL_PRESETS (src/09-style.js), plus the Zagato theme's own picture. Every other picture
# (porsche, knight: not for publishing; and the -grey and thumbnail of each) stays in plugin/art/wall but is left out of Vision, to keep the release zip small (a test checks this list)
WALL_SHIP=(ridge umbra ebony mound slope summit bleach pine chalk veil zagato)
for f in dist/vision/art/wall/*.jpg(N) dist/vision/art/wall/thumb/*.jpg(N); do
  k=${${f:t:r}%-grey}
  (( ${WALL_SHIP[(Ie)$k]} )) || rm -f "$f"
done
# The pictures are their own download, not part of the plugin (the Obsidian store only fetches main.js, manifest.json and
# styles.css): dist/vision-backgrounds.zip holds the "Vision Backgrounds" folder people put in their vault (WALL_FOLDER)
rm -rf "dist/Vision Backgrounds" dist/vision-backgrounds.zip
mv dist/vision/art/wall "dist/Vision Backgrounds"
rmdir dist/vision/art
printf '%s\n' 'Put the whole "Vision Backgrounds" folder at the top of your Obsidian vault, then pick one in Vision: Style, Background.' \
  'Kéo cả thư mục "Vision Backgrounds" vào thư mục gốc của vault, rồi chọn hình trong Vision.' 'Photos from Unsplash.' > "dist/Vision Backgrounds/READ ME.txt"
(cd dist && zip -qrX vision-backgrounds.zip "Vision Backgrounds")
python3 - <<'PY2'
import base64, json, os, re
def lock(path, look, sibling):
    s = open(path).read()
    s, n = re.subn(r"const BUILD_LOOK = '';", f"const BUILD_LOOK = '{look}';", s, count=1); assert n == 1
    s, n = re.subn(r"const SIBLING_ID = '';", f"const SIBLING_ID = '{sibling}';", s, count=1); assert n == 1
    open(path, 'w').write(s)
def embed_assets(path):
    s = open(path).read()
    fonts = {}
    for fname in ('InterVariable.woff', 'InterTight.ttf', 'GeistMono-Variable.woff2'):
        fpath = os.path.join('plugin', 'fonts', fname)
        fonts[fname] = base64.b64encode(open(fpath, 'rb').read()).decode('ascii')
    spec_all = json.load(open('plugin/art/art.json'))
    spec = {'firms': spec_all.get('firms', {}), 'platforms': spec_all.get('platforms', {})}
    firms = {}
    for key in sorted(set(spec['firms'].values())):
        fpath = os.path.join('plugin', 'art', 'firm', f'{key}.png')
        if os.path.exists(fpath): firms[key] = base64.b64encode(open(fpath, 'rb').read()).decode('ascii')
    platforms = {}
    for key in sorted(set(spec['platforms'].values())):
        fpath = os.path.join('plugin', 'art', 'platform', f'{key}.png')
        if os.path.exists(fpath): platforms[key] = base64.b64encode(open(fpath, 'rb').read()).decode('ascii')
    art_payload = json.dumps({'spec': spec, 'firms': firms, 'platforms': platforms}, separators=(',', ':'))
    fonts_payload = json.dumps(fonts, separators=(',', ':'))
    s, n = re.subn(r"const BUNDLED_FONTS_B64 = \{\};", lambda _: f"const BUNDLED_FONTS_B64 = {fonts_payload};", s, count=1); assert n == 1
    s, n = re.subn(r"const BUNDLED_ART_DATA = null;", lambda _: f"const BUNDLED_ART_DATA = {art_payload};", s, count=1); assert n == 1
    open(path, 'w').write(s)
# Vision draws its own certificate only (src/31e): Classic's designs, the plays on prop firms' brands included, are cut out of its build
def strip_certificates(path):
    s = open(path).read()
    # two plain drawing helpers from that file are used elsewhere: they stay
    keep = ''.join(re.search(r"(?:\n/\*\*[^\n]*\*/)?\nfunction %s\(.*?\n\}\n" % name, s, flags=re.S).group(0) for name in ('roundRect', 'seeded'))
    i = s.index("// ---------- nine more drawn certificate designs"); j = s.index("\n// ---------- ", i + 20)
    s = s[:i] + "const DRAWN_CERTS = {};\n" + keep + s[j:]
    i = s.index("// ---------- the drawn certificates' objects in three dimensions"); j = s.index("\n// ---------- ", i + 20)
    s = s[:i] + s[j:]
    i = s.index("// ---------- seven more drawn certificates"); j = s.index("\n// ---------- ", i + 20)
    s = s[:i] + "const MORE_DRAWN_CERTS = {};\n" + s[j:]
    for name in ('drawPayoutsCertificate', 'drawCertifiedCertificate', 'drawBreakoutCertificate'):
        s, n = re.subn(r"\nfunction %s\(.*?\n\}\n" % name, "\n", s, count=1, flags=re.S); assert n == 1, name
    s, n = re.subn(r"const CERT_SKINS = \[.*?\n\];\n", "const CERT_SKINS = [{ key: 'classic', name: 'Vision', tier: '' }, { key: 'certified', name: 'Vision', tier: '' }];\n", s, count=1, flags=re.S); assert n == 1
    s, n = re.subn(r"\{ payouts: drawPayoutsCertificate, certified: drawCertifiedCertificate, breakout: drawBreakoutCertificate, ", "{ ", s, count=1); assert n == 1
    open(path, 'w').write(s)
strip_certificates('dist/vision/main.js')
embed_assets('dist/vision/main.js')
# Vision: its own plugin id everywhere (view types, styles, the plugin lookup), but the same notes format
for f in ('main.js', 'styles.css'):
    s = open('dist/vision/' + f).read()
    s = s.replace('truevision-journal', 'vision-journal').replace('vision-journal-package', 'truevision-journal-package')
    open('dist/vision/' + f, 'w').write(s)
lock('dist/vision/main.js', 'liquid', '')  # no sibling: Vision runs beside True Journal 0.99.1, which has its own ids
m = json.load(open('plugin/manifest.json'))
v = dict(m); v['id'] = 'vision-journal'; v['name'] = 'Vision Journal'; v['author'] = 'daniel'; v['description'] = 'A quiet trade journal in glass. Log every trade as a Markdown note, review it with guided questions, and read your edge at a glance: P&L, win rate and the habits behind them.'
json.dump(v, open('dist/vision/manifest.json', 'w'), indent=2)
with open('dist/vision/manifest.json', 'a') as mf: mf.write('\n')
json.dump(v, open('manifest.json', 'w'), indent=2)
with open('manifest.json', 'a') as mf: mf.write('\n')
PY2
node --check dist/vision/main.js
