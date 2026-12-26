"""ポップ用フォントを、ゲーム内で使う文字だけに絞る。  python3 scripts/font.py <MochiyPopOne.ttf>"""
import glob, subprocess, sys
t = ''.join(open(f, encoding='utf8').read() for f in glob.glob('src/**/*.ts*', recursive=True))
chars = ''.join(sorted({c for c in t if ord(c) > 0x7f} | {chr(i) for i in range(32, 127)}))
subprocess.run([sys.executable, '-m', 'fontTools.subset', sys.argv[1], '--text=' + chars, '--flavor=woff2', '--layout-features=', '--output-file=src/ui/mochiy-pop-subset.woff2'], check=True)
print(len(chars), '字')
