#!/usr/bin/env python3
# 打包为自包含单文件 HTML（内联 CSS / JS / 头像）
import base64, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
html = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()

css = open(os.path.join(ROOT, 'assets/styles.css'), encoding='utf-8').read()
html = html.replace('<link rel="stylesheet" href="assets/styles.css">', '<style>\n' + css + '\n</style>')

for src in ['vendor/three.min.js', 'data/app-data.js', 'assets/app-core.js',
            'assets/app-charts.js', 'assets/app-stage.js', 'assets/csv-import.js', 'assets/app-ui.js']:
    tag = '<script src="%s"></script>' % src
    if tag not in html:
        raise SystemExit('missing tag: ' + tag)
    code = open(os.path.join(ROOT, src), encoding='utf-8').read().replace('</script', '<\\/script')
    html = html.replace(tag, '<script>\n' + code + '\n</script>')

svg = open(os.path.join(ROOT, 'assets/img/advisor.svg'), 'rb').read()
b64 = base64.b64encode(svg).decode()
html = html.replace('assets/img/advisor.svg', 'data:image/svg+xml;base64,' + b64)

if re.search(r'(src|url\()="?assets/', html):
    raise SystemExit('still has local asset refs')

out = os.path.join(ROOT, '抖音创作者作战室-演示版.html')
open(out, 'w', encoding='utf-8').write(html)
print(out, len(html.encode('utf-8')), 'bytes')
