"""2台同時の対戦テスト。  python3 e2e/duel.py <URL> <保存先>   サーバーは npx wrangler dev"""
import sys, pathlib, time
from playwright.sync_api import sync_playwright
URL, OUT = sys.argv[1:3]; bad = []
def ok(n, c, i=''):
    print(('OK  ' if c else 'NG  ') + n, '' if c else i)
    if not c: bad.append(n)
# claude.ai の room の代わり。同じブラウザ内の2ページを、遅延200ms・欠落30%でつなぐ
MOCK = """(()=>{const bc=new BroadcastChannel('room'),me=Math.random().toString(36).slice(2,14).padEnd(12,'x');const rooms={};
const mk=n=>{const others=new Map();let mine={};const R={presence(p){for(const k in p)p[k]===null?delete mine[k]:mine[k]=p[k];if(Math.random()>.3)bc.postMessage({n,id:me,p:JSON.parse(JSON.stringify(mine))});return Promise.resolve()},peers:()=>[{peer:me,sameTab:true,isMe:true,kind:'viewer',guest:false,presence:mine},...[...others].map(([peer,presence])=>({peer,sameTab:false,isMe:false,kind:'viewer',guest:true,presence}))],connected:()=>true,onConnection(f){setTimeout(()=>f(true),50);return()=>{}},leave(){bc.postMessage({n,id:me,gone:1});delete rooms[n];return Promise.resolve()},_in(m){setTimeout(()=>{if(m.gone)others.delete(m.id);else others.set(m.id,m.p)},200)},_hi(){bc.postMessage({n,id:me,p:mine})}};rooms[n]=R;setInterval(()=>rooms[n]===R&&R._hi(),1500);return R};
bc.onmessage=e=>rooms[e.data.n]?._in(e.data);const lobby=mk('');lobby.join=n=>window.__nojoin?Promise.reject({code:'not_permitted'}):Promise.resolve(rooms[n]||mk(n));window.claude={use:async n=>n==='room'?lobby:null}})()"""
SET = """rows=>{const s=__game.e.s;s.board=Array(64).fill(null);rows.forEach((r,y)=>[...r].forEach((c,x)=>{if(c=='#')s.board[y*8+x]={c:(x+y)%6,k:'n'}}));s.tray=[{id:900,cells:[[0,0],[0,1],[0,2]],c:3,sp:null},{id:901,cells:[[0,0]],c:4,sp:null},{id:902,cells:[[0,0],[1,0]],c:5,sp:null}]}"""
E = "(k)=>{const s=__game.e.s;return k==='sent'?s.vs.sent:k==='pend'?s.vs.pend:k==='junk'?s.board.filter(c=>c&&(c.k==='erode'||c.k==='curse')).length:k==='fill'?s.board.filter(Boolean).length:s.time}"
def run(tag, a, b, code=True):
    ea, eb = [], []
    for pg, e in ((a, ea), (b, eb)): pg.on('pageerror', lambda x, e=e: e.append(str(x)))
    for pg, n in ((a, 'アオイ'), (b, 'ミナト')):
        pg.goto(URL + '#test'); pg.wait_for_function("()=>window.__game&&document.querySelector('.link.on')", timeout=20000); pg.fill('#name', n)
    if tag == 'ws': a.wait_for_timeout(300); a.screenshot(path=f'{OUT}/home.png')
    if code:
        a.click('[data-act=make]'); a.wait_for_selector('[data-testid=code]'); c = a.inner_text('[data-testid=code]')
        b.click('[data-act=join]'); b.fill('#code', c); b.click('text=入る >> nth=-1')
    else: a.click('[data-act=random]'); b.wait_for_timeout(400); b.click('[data-act=random]')
    a.wait_for_selector('[data-testid=foe]', timeout=15000); b.wait_for_selector('[data-testid=foe]', timeout=15000)
    a.wait_for_function("()=>document.querySelector('[data-testid=foe]')?.innerText==='ミナト'"); ok(tag + ' 相手の名前が出る', b.inner_text('[data-testid=foe]') == 'アオイ')
    if tag == 'ws': a.screenshot(path=f'{OUT}/room.png')
    a.click('[data-act=ready]'); a.wait_for_timeout(500); ok(tag + ' 片方だけでは始まらない', not a.evaluate('!!__game.e')); b.click('[data-act=ready]')
    for pg in (a, b): pg.wait_for_function('()=>__game.e&&__game.playing', timeout=15000)
    ok(tag + ' 同じ手持ちで開始', a.evaluate('JSON.stringify(__game.e.s.tray)') == b.evaluate('JSON.stringify(__game.e.s.tray)'))
    a.evaluate(SET, ['#######.', '#######.', '#######.', '#.#', '##..##']); a.evaluate("()=>__game.e.place(0,7,0)"); a.wait_for_timeout(250)
    sent = a.evaluate(E, 'sent'); 
    if tag == 'ws': a.screenshot(path=f'{OUT}/attack.png')
    b.wait_for_function("n=>__game.e.s.vs.pend>=n", arg=sent, timeout=6000); ok(f'{tag} 攻撃 {sent} が届く', sent == 5, sent); b.wait_for_timeout(500); b.screenshot(path=f'{OUT}/{tag}_incoming.png')
    b.wait_for_timeout(4300); ok(tag + ' おじゃまが落ちる', b.evaluate(E, 'junk') == 5, b.evaluate(E, 'junk'))
    a.wait_for_timeout(1500); ok(tag + ' 相手の盤面が見える', a.evaluate("__game.r.rival.board.filter(Boolean).length") == b.evaluate(E, 'fill'), (a.evaluate("__game.r.rival.board.filter(Boolean).length"), b.evaluate(E, 'fill')))
    # JAM を指で操作
    a.evaluate('()=>{__game.e.s.energy=100}'); a.wait_for_timeout(150); a.click('[data-skill=jam]'); a.wait_for_timeout(250)
    if tag == 'ws': a.screenshot(path=f'{OUT}/jam.png')
    b.evaluate(SET, ['', '', '', '', '', '', '', '#']); a.wait_for_timeout(1200)
    p = a.evaluate("()=>{const L=__game.r.L;return [L.board.x+L.cs*3.5,L.board.y+L.cs*2.5]}"); a.mouse.click(*p)
    b.wait_for_function("()=>__game.e.s.vs.jams.length===1", timeout=6000); b.wait_for_timeout(2400)
    ok(tag + ' JAMが狙った4マスに入る', b.evaluate("[19,20,27,28].map(i=>__game.e.s.board[i]?.k).join()") == 'curse,erode,erode,erode', b.evaluate("[19,20,27,28].map(i=>__game.e.s.board[i]?.k).join()"))
    # 決着
    b.evaluate("()=>{const s=__game.e.s;s.lastChanceUsed=true;s.energy=0;for(let i=0;i<64;i++)s.board[i]=((i%8)+(i>>3))%2?{c:1,k:'n'}:null;s.tray=[{id:1,cells:[[0,0]],c:1,sp:null},{id:2,cells:[[0,0],[1,0],[2,0]],c:1,sp:null},null];s.combo=0;__game.e.place(0,0,0)}")
    a.wait_for_timeout(700); 
    if tag == 'ws': a.screenshot(path=f'{OUT}/ko.png')
    for pg in (a, b): pg.wait_for_selector('[data-testid=result]', timeout=9000)
    ok(tag + ' 勝敗が両方で一致', (a.inner_text('[data-testid=result]'), b.inner_text('[data-testid=result]')) == ('WIN!', 'LOSE')); a.screenshot(path=f'{OUT}/{tag}_win.png')
    b.click('[data-act=again]'); a.wait_for_timeout(400); a.click('[data-act=again]')
    for pg in (a, b): pg.wait_for_function('()=>__game.e&&__game.playing', timeout=15000)
    ok(tag + ' 再戦で新しい手持ち・おじゃま0', a.evaluate('JSON.stringify(__game.e.s.tray)') == b.evaluate('JSON.stringify(__game.e.s.tray)') and b.evaluate(E, 'pend') == 0 and b.evaluate(E, 'junk') == 0)
    ok(tag + ' 勝ち数が残る', a.evaluate('__battle().view.wins.join()') == '1,0' and b.evaluate('__battle().view.wins.join()') == '0,1')
    ok(tag + ' エラーなし', not ea + eb, ea + eb)
with sync_playwright() as p:
    br = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    new = lambda: br.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=2, has_touch=True, is_mobile=True, locale='ja-JP')
    c1, c2 = new(), new(); a, b = c1.new_page(), c2.new_page(); run('ws', a, b)
    c = new().new_page(); c.goto(URL); c.wait_for_selector('.link.on'); print('--- 切断')
    c2.close(); t = time.time(); a.wait_for_selector('[data-testid=result]', timeout=25000); ok('切断で勝ちになる(%.0f秒)' % (time.time() - t), 'WIN' in a.inner_text('[data-testid=result]') and a.locator('text=通信が切れました').count() == 1)
    c1.close(); c3, c4 = new(), new(); run('match', c3.new_page(), c4.new_page(), code=False); c3.close(); c4.close()
    for tag, extra in (('room', ''), ('lobby', 'window.__nojoin=1;')):
        cx = new(); cx.add_init_script(MOCK + ';' + extra); run(tag, cx.new_page(), cx.new_page()); cx.close()
print('\n失敗:', bad or 'なし')
