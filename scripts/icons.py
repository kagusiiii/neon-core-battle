"""コアの絵からアプリアイコンを書き出す（開発用。vite dev が必要）"""
import base64, sys
from playwright.sync_api import sync_playwright
JS = """async ([s,k])=>{const {drawCore}=await import('/src/render/core3d.ts');const {Sprites}=await import('/src/render/sprites.ts');const c=document.createElement('canvas');c.width=c.height=s;const g=c.getContext('2d');const f=g.createRadialGradient(s/2,s*.45,0,s/2,s/2,s*.75);f.addColorStop(0,'#16286e');f.addColorStop(1,'#03040f');g.fillStyle=f;g.fillRect(0,0,s,s);drawCore(g,s/2,s/2,s*k,2.6,new Sprites('crystal'));return c.toDataURL('image/png').split(',')[1]}"""
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); pg.goto(sys.argv[1])
    for n, s, k in [('icon-192', 192, .5), ('icon-512', 512, .5), ('icon-180', 180, .48), ('icon-maskable', 512, .38)]:
        open(f'public/{n}.png', 'wb').write(base64.b64decode(pg.evaluate(JS, [s, k])))
