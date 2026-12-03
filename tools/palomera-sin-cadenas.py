#!/usr/bin/env python3
"""
TatoCine · tools/palomera-sin-cadenas.py  (2 dic 2026, pedido del dueño: la palomera SIN cadenas)
Toma el dibujo de icons/palomera/icon-512.png de antes (con cadenas), conserva las palomitas y el borde del balde,
y REDIBUJA el cuerpo del balde (rayas rojas y blancas en perspectiva, contorno azul oscuro, lado derecho en sombra y la
sombra del piso) sin las cadenas. Resultado: icons/palomera-src.png (1024×1024), la fuente de tools/gen-icons.py.
Uso (una sola vez; ya está hecho): python3 tools/palomera-sin-cadenas.py <icon-512 con cadenas>
"""
import os, sys
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = Image.open(sys.argv[1]).convert("RGB")           # 512×512, sujeto al 76 %
BG = src.getpixel((5, 5))
K = 4                                                   # supermuestreo
S = 1024 * K / 512                                      # coordenadas de 512 → lienzo grande
VPX, VPY = 247, 1229                                    # punto de fuga de las rayas (medido en el dibujo)
uL, uR = (110 - VPX) / (VPY - 196), (383 - VPX) / (VPY - 196)
TOP, BOT_Y, RY = 176, 420, 27                           # inicio del cuerpo, centro y radio vertical de la base curva
def xat(u, y): return VPX + u * (VPY - y)

# contorno del cuerpo: lado izquierdo, base en arco (media elipse) y lado derecho
pts = [(xat(uL, TOP), TOP)]
xl, xr = xat(uL, BOT_Y), xat(uR, BOT_Y)
cx, rx = (xl + xr) / 2, (xr - xl) / 2
import math
for i in range(0, 61):
    a = math.pi - math.pi * i / 60                      # de la izquierda a la derecha por abajo
    pts.append((cx + rx * math.cos(a), BOT_Y + RY * math.sin(a)))
pts.append((xat(uR, TOP), TOP))
big = lambda p: [(x * S, y * S) for x, y in p]

W = 1024 * K
canvas = src.resize((W, W), Image.LANCZOS)
d = ImageDraw.Draw(canvas)
# 1) borrar todo lo que está debajo del borde (cadenas, cuerpo viejo) con el fondo
d.rectangle([0, TOP * S, W, W], fill=BG)
# 2) sombra del piso
d.ellipse([(cx - rx * 1.12) * S, (BOT_Y + RY - 12) * S, (cx + rx * 1.12) * S, (BOT_Y + RY + 14) * S], fill=(9, 11, 13))
# 3) rayas: franjas entre fronteras en el espacio u (medidas en la fila 210 del dibujo)
RED, WHITE = (224, 48, 42), (251, 252, 250)
RED_S, WHITE_S = (152, 28, 36), (184, 193, 199)          # lado derecho en sombra
bounds_x = [133, 161, 194, 227, 263, 296, 323, 351]
bu = [uL - 0.02] + [(x - VPX) / (VPY - 210) for x in bounds_x] + [uR + 0.02]
body = Image.new("L", (W, W), 0); ImageDraw.Draw(body).polygon(big(pts), fill=255)
stripes = Image.new("RGB", (W, W), BG); sd = ImageDraw.Draw(stripes)
SHADE_U = (318 - VPX) / (VPY - 210)
for i in range(len(bu) - 1):
    red = i % 2 == 0
    a, b = bu[i], bu[i + 1]
    for lo, hi, shaded in ((a, min(b, SHADE_U), False), (max(a, SHADE_U), b, True)):
        if hi <= lo: continue
        col = (RED_S if red else WHITE_S) if shaded else (RED if red else WHITE)
        y0, y1 = TOP - 2, BOT_Y + RY + 4
        sd.polygon(big([(xat(lo, y0), y0), (xat(hi, y0), y0), (xat(hi, y1), y1), (xat(lo, y1), y1)]), fill=col)
# borde inferior del aro, columna por columna: banda blanca del aro → línea azul oscura → (aquí empieza el cuerpo)
isN = lambda p: p[2] > p[0] and sum(p) < 260
isW = lambda p: min(p) > 170
cut = {}
for x in range(512):
    c, st = 205, 0
    for y in range(165, 206):
        p = src.getpixel((x, y))
        if st == 0 and isW(p): st = 1
        elif st == 1 and isN(p): st = 2
        elif st == 2 and not isN(p): c = y; break
    cut[x] = c
# curva suave: parábola por mínimos cuadrados (2 pasadas, quitando columnas raras) en la zona del cuerpo
def fit(xs):                                             # y = a·x² + b·x + c (ecuaciones normales, sin numpy)
    ys = [cut[x] for x in xs]
    S_ = lambda k: sum(x ** k for x in xs); T = lambda k: sum((x ** k) * y for x, y in zip(xs, ys))
    M = [[S_(4), S_(3), S_(2), T(2)], [S_(3), S_(2), S_(1), T(1)], [S_(2), S_(1), len(xs), T(0)]]
    for i in range(3):
        for j in range(i + 1, 3):
            f = M[j][i] / M[i][i]; M[j] = [a - f * b for a, b in zip(M[j], M[i])]
    c = [0, 0, 0]
    for i in (2, 1, 0): c[i] = (M[i][3] - sum(M[i][k] * c[k] for k in range(i + 1, 3))) / M[i][i]
    return c
xs = [x for x in range(112, 384) if cut[x] < 205]
cf = fit(xs)
ev = lambda c, x: c[0] * x * x + c[1] * x + c[2]
xs = [x for x in xs if abs(cut[x] - ev(cf, x)) < 2.5]
cf = fit(xs)
for x in range(108, 388): cut[x] = int(round(ev(cf, x)))
keep = Image.new("L", (512, 512), 0); kd = ImageDraw.Draw(keep)
for x in range(512): kd.line([(x, 0), (x, cut[x] - 1)], fill=255)
# sombra suave bajo el aro (como en el dibujo)
shadow = Image.new("L", (512, 512), 0); sh = ImageDraw.Draw(shadow)
for x in range(512): sh.line([(x, cut[x]), (x, cut[x] + 6)], fill=110)
shadow = shadow.resize((W, W), Image.BILINEAR).filter(ImageFilter.GaussianBlur(2.5 * S))
stripes = Image.composite(Image.new("RGB", (W, W), (60, 20, 30)), stripes, shadow)
canvas.paste(stripes, (0, 0), body)
# 4) contorno azul oscuro (lados y base; arriba lo tapa el borde)
OUT_C = (20, 35, 58)
d.line(big(pts), fill=OUT_C, width=int(5 * S), joint="curve")
for p in (pts[0], pts[-1]):
    r = 2.5 * S; d.ellipse([p[0] * S - r, p[1] * S - r, p[0] * S + r, p[1] * S + r], fill=OUT_C)
# 5) el borde y las palomitas originales encima (hasta justo debajo del borde)
canvas.paste(src.resize((W, W), Image.LANCZOS), (0, 0), keep.resize((W, W), Image.BILINEAR))
out = canvas.resize((1024, 1024), Image.LANCZOS)
dst = os.path.join(ROOT, "icons", "palomera-src.png")
out.save(dst, optimize=True)
print("→", dst)
