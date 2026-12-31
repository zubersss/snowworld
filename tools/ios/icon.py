"""The app's icon out of a picture the game drew (docs/store/art/icon-render.png): cut close, lifted for small sizes, and lightning between his hands."""
import random, sys, math
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance, ImageChops
random.seed(int(sys.argv[1]) if len(sys.argv) > 1 else 5); S = 1024
im = Image.open('docs/store/art/icon-render.png').convert('RGB').crop((58, 116, 966, 1024)).resize((S * 2, S * 2), Image.LANCZOS)
im = im.point([min(255, int(255 * (i / 255) ** .74 * 1.06)) for i in range(256)] * 3); im = ImageEnhance.Contrast(im).enhance(1.22); im = ImageEnhance.Color(im).enhance(1.35)
def bolt(a, b, rough, n=7):
    P = [a, b]
    for k in range(n):
        Q = [P[0]]
        for p, q in zip(P, P[1:]):
            l = math.dist(p, q); t = random.gauss(0, rough) * l; m = ((p[0] + q[0]) / 2 - (q[1] - p[1]) / l * t, (p[1] + q[1]) / 2 + (q[0] - p[0]) / l * t); Q += [m, q]
        P = Q
    return P
k = 2 * S / 908; at = lambda x, y: ((x - 58) * k, (y - 116) * k); left, right = at(160, 385), at(885, 370); top = at(512, 150)
lines = [(bolt(left, top, .13), 13), (bolt(right, top, .13), 13), (bolt(top, at(560, 60), .12), 15), (bolt(left, at(60, 90), .14), 8), (bolt(right, at(980, 80), .14), 8)]
for P, w in lines[:2]:
    for _ in range(3): i = random.randrange(20, 110); p = P[i]; a = random.uniform(-2.6, -.5); l = random.uniform(130, 330); lines.append((bolt(p, (p[0] + math.cos(a) * l, p[1] + math.sin(a) * l), .16, 5), 5))
glow = Image.new('RGB', im.size); d = ImageDraw.Draw(glow)
for P, w in lines: d.line(P, fill=(70, 255, 160), width=w * 3, joint='curve')
for p in (left, right, top): d.ellipse((p[0] - 60, p[1] - 60, p[0] + 60, p[1] + 60), fill=(80, 255, 170))
for r, f in ((90, 1.5), (34, 1.0), (10, .9)): im = ImageChops.add(im, ImageEnhance.Brightness(glow.filter(ImageFilter.GaussianBlur(r))).enhance(f))
core = Image.new('RGB', im.size); d = ImageDraw.Draw(core)
for P, w in lines: d.line(P, fill=(235, 255, 246), width=w, joint='curve')
im = ImageChops.lighter(im, core.filter(ImageFilter.GaussianBlur(1.5)))
v = Image.radial_gradient('L').resize(im.size); im = Image.composite(im, ImageEnhance.Brightness(im).enhance(.45), v.point([max(0, min(255, int(255 - (i - 120) * 1.5))) for i in range(256)]))
im = im.resize((S, S), Image.LANCZOS); im.save('ios/MagusValley/Assets.xcassets/AppIcon.appiconset/icon.png')
b = Image.new('RGB', (1024 + 260, 1024), '#888'); b.paste(im, (0, 0)); y = 20
for s in (180, 120, 80, 58, 40): b.paste(im.resize((s, s), Image.LANCZOS), (1064, y)); y += s + 30
b.save('/home/user/studio/shots/icon2.jpg', quality=90)
