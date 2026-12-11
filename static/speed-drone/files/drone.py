"""
Скоростной tail-sitter квадрокоптер 12S — v3. Параметрическая модель под 3D-печать (CadQuery 2.x).
Запуск:  python3 drone.py   -> stl/, step/

Ось Z — продольная ось аппарата и ось тяги. z = 0 — хвост (аппарат стоит на хвосте), нос сверху.
Сторона +X — «верх» в скоростном заезде (туда смотрит антенна GNSS), −X — «низ» (там пилончик ПВД).
Все размеры в мм.

v3 относительно v2:
  * камера DJI O4 Air Unit Pro за плоским окном в носу, ПВД (трубка Прандтля) вынесен на пилончик снизу носа;
  * кассета под серийные ESC APD 120F3[X] V2 (70x30), плата конденсаторов на рамке;
  * салазки под серийные Matek H743 + FCHUB-12S (30.5), VTX и GNSS M9N-G4-3100 на «языке»;
  * карбоновые лонжероны Ø3 через пилоны и гондолы; стартовый стол.
"""
import math
import os
import cadquery as cq

# ----------------------------------------------------------------- корпус
R_OUT = 50.0                # Ø100
WALL = 2.4
R_IN = R_OUT - WALL         # Ø95.2

# байонет
COLLAR_R = 45.0
COLLAR_LEN = 14.0
SPIG_RO = 44.8              # зазор 0.2 на сторону
SPIG_RI = 42.8              # проход Ø85.6 для АКБ и плат
SPIG_LEN = 12.0
LUG_RO = 46.5
GROOVE_RO = 46.9
LUG_W_DEG = 12.0
SLOT_W_DEG = 15.0
TWIST_DEG = 30.0
LUG_DEPTH = (4.4, 8.6)
GROOVE_DEPTH = (4.0, 9.0)

Z_TAIL_TOP = 170.0
Z_MID_TOP = 420.0

# нос: касательная оживальная поверхность длиной NOSE_OGIVE, срезанная плоским окном на радиусе NOSE_TIP_R
NOSE_OGIVE = 160.0
NOSE_TIP_R = 19.0
NOSE_WALL = 1.8

# камера DJI O4 Air Unit Pro: 25.55 (по оси) x 20 (Y) x 23.3 (X), объектив ~Ø14
CAM_D, CAM_W, CAM_H = 25.6, 20.0, 23.3
WINDOW_D, WINDOW_T = 33.6, 1.0          # поликарбонат 1 мм

# ПВД: трубка Прандтля Ø4 на пилончике снизу (−X)
PITOT_D = 4.0

# ----------------------------------------------------------------- силовая установка
N_MOT = 4
MOT_R = 135.0
MOT_ANG0 = 45.0
PROP_D = 6 * 25.4
POD_R = 21.0
POD_LEN = 90.0
POD_BORE = 17.0
MOT_HOLE_R = (9.5, 9.5 * math.sqrt(2))  # паз M3: окружность Ø19 … квадрат 19x19
MOT_DIA, MOT_LEN = 37.2, 51.1           # T-Motor Velox V3115 (с валом)

FIN_U0, FIN_U1 = R_OUT - 2.0, MOT_R - 12.0
FIN_ROOT = (22.0, 112.0)
FIN_TIP = (14.0, 86.0)
FIN_T_ROOT, FIN_T_TIP = 8.0, 6.0
WIRE_CH_Z = (55.0, 64.0)
WIRE_CH_T = 4.6
SPAR_Z, SPAR_D = 38.0, 3.2              # карбоновый пруток Ø3

# АКБ 2 x 6S ~2200 мА·ч, бок о бок узкими сторонами
BAT_W, BAT_H, BAT_L = 35.0, 42.0, 106.0

# ESC: APD 120F3[X] V2 (габарит по продавцам ~70x30; сверить). Для своих плат из ролика: 90, 26, 15
ESC_L, ESC_W, ESC_S = 70.0, 30.0, 17.0
CAP_SQ = 62.0

FCHUB_W, FCHUB_H = 55.0, 50.0           # Matek FCHUB-12S V2
FC_SQ = 36.0                            # Matek H743, крепёж 30.5
GNSS_SQ, GNSS_T = 36.0, 12.0            # Matek M9N-G4-3100, крепёж 30.5


# ----------------------------------------------------------------- утилиты
def cyl(r, z0, z1, x=0.0, y=0.0):
    return cq.Workplane("XY").workplane(offset=z0).center(x, y).circle(r).extrude(z1 - z0)


def ring(ro, ri, z0, z1):
    return cyl(ro, z0, z1).cut(cyl(ri, z0 - 1, z1 + 1))


def box(dx, dy, dz, cx=0.0, cy=0.0, cz=0.0):
    return cq.Workplane("XY").box(dx, dy, dz).translate((cx, cy, cz))


def sector(ro, ri, z0, z1, a0, a1):
    span = a1 - a0
    s = cq.Solid.makeCylinder(ro, z1 - z0, cq.Vector(0, 0, z0), cq.Vector(0, 0, 1), span)
    if ri > 0:
        s = s.cut(cq.Solid.makeCylinder(ri, z1 - z0, cq.Vector(0, 0, z0), cq.Vector(0, 0, 1), span))
    s = s.rotate(cq.Vector(0, 0, 0), cq.Vector(0, 0, 1), a0)
    return cq.Workplane("XY").add(s)


def radial_hole(d, z, ang, r0, r1):
    a = math.radians(ang)
    c = cq.Solid.makeCylinder(d / 2, r1 - r0, cq.Vector(r0 * math.cos(a), r0 * math.sin(a), z),
                              cq.Vector(math.cos(a), math.sin(a), 0))
    return cq.Workplane("XY").add(c)


def rod(d, p0, p1):
    v = cq.Vector(*p1) - cq.Vector(*p0)
    return cq.Workplane("XY").add(cq.Solid.makeCylinder(d / 2, v.Length, cq.Vector(*p0), v.normalized()))


def union_all(items):
    out = None
    for it in items:
        out = it if out is None else out.union(it)
    return out


def largest(w):
    return cq.Workplane("XY").add(max(w.solids().vals(), key=lambda s: s.Volume()))


# ----------------------------------------------------------------- байонет
def female_cuts(z_mouth, direction):
    def zr(a, b):
        z0, z1 = z_mouth + direction * a, z_mouth + direction * b
        return min(z0, z1), max(z0, z1)
    parts = []
    for k in range(3):
        a = k * 120.0
        z0, z1 = zr(-1.0, GROOVE_DEPTH[1])
        parts.append(sector(GROOVE_RO, COLLAR_R - 0.5, z0, z1, a - SLOT_W_DEG / 2, a + SLOT_W_DEG / 2))
        g0, g1 = zr(*GROOVE_DEPTH)
        parts.append(sector(GROOVE_RO, COLLAR_R - 0.5, g0, g1, a - SLOT_W_DEG / 2, a + TWIST_DEG + LUG_W_DEG / 2 + 2.0))
    parts.append(radial_hole(2.4, z_mouth + direction * 2.0, 90.0, COLLAR_R - 1, R_OUT + 1))
    return union_all(parts)


def male_spigot(z_shoulder, direction):
    z0, z1 = sorted([z_shoulder - direction * 0.5, z_shoulder + direction * SPIG_LEN])
    sp = ring(SPIG_RO, SPIG_RI, z0, z1)
    ro, ri, zs, d = R_IN + 0.3, SPIG_RI, z_shoulder, direction
    prof = [(ri, zs), (ro, zs), (ro, zs - d * (3 + ro - ri)), (ri, zs - d * 3)]
    sp = sp.union(cq.Workplane("XZ").polyline(prof).close().revolve(360, (0, 0, 0), (0, 1, 0)))
    for k in range(3):
        a = k * 120.0
        l0, l1 = sorted([zs + d * LUG_DEPTH[0], zs + d * LUG_DEPTH[1]])
        sp = sp.union(sector(LUG_RO, SPIG_RO - 0.6, l0, l1, a - LUG_W_DEG / 2, a + LUG_W_DEG / 2))
    sp = sp.cut(radial_hole(1.8, zs + d * 2.0, 90.0 - TWIST_DEG, SPIG_RI - 1, LUG_RO + 1))
    return sp


# ----------------------------------------------------------------- 01 хвост
def fin(theta):
    def prof(chord, t):
        te, le = chord
        c = le - te
        return [(0, le), (t / 2, le - 0.22 * c), (t / 2, te + 0.18 * c),
                (0, te), (-t / 2, te + 0.18 * c), (-t / 2, le - 0.22 * c)]
    f = (cq.Workplane("YZ", origin=(FIN_U0, 0, 0)).polyline(prof(FIN_ROOT, FIN_T_ROOT)).close()
         .workplane(offset=FIN_U1 - FIN_U0).polyline(prof(FIN_TIP, FIN_T_TIP)).close()
         .loft(ruled=True))
    return f.rotate((0, 0, 0), (0, 0, 1), theta)


def pod_xy(theta):
    a = math.radians(theta)
    return MOT_R * math.cos(a), MOT_R * math.sin(a)


THETAS = [MOT_ANG0 + 90 * k for k in range(N_MOT)]


def motor_mount_cuts(x, y, z_face):
    c = cyl(5.5, z_face - 6, z_face + 1, x, y)
    for k in range(4):
        a = math.radians(45 + 90 * k)
        rm = sum(MOT_HOLE_R) / 2
        L = MOT_HOLE_R[1] - MOT_HOLE_R[0]
        c = c.union(cq.Workplane("XY").workplane(offset=z_face - 6)
                    .center(x + rm * math.cos(a), y + rm * math.sin(a))
                    .slot2D(L + 3.3, 3.3, math.degrees(a)).extrude(7))
    return c


def tail_section():
    body = cyl(R_OUT, 0, Z_TAIL_TOP)
    for th in THETAS:
        x, y = pod_xy(th)
        pod = (cq.Workplane("XY").center(x, y).circle(POD_R).extrude(POD_LEN)
               .faces("<Z").edges().chamfer(2.5).faces(">Z").edges().fillet(2.0))
        body = body.union(pod).union(fin(th))
    body = body.cut(cyl(R_IN, -1, Z_TAIL_TOP + 0.01))
    body = body.union(male_spigot(Z_TAIL_TOP, +1))
    for th in THETAS:
        x, y = pod_xy(th)
        body = body.cut(cyl(POD_BORE, 4, POD_LEN - 5, x, y))
        body = body.cut(motor_mount_cuts(x, y, POD_LEN))
        ch = (box(MOT_R - R_IN + 6, WIRE_CH_T, WIRE_CH_Z[1] - WIRE_CH_Z[0],
                  (MOT_R + R_IN - 6) / 2, 0, sum(WIRE_CH_Z) / 2).rotate((0, 0, 0), (0, 0, 1), th))
        body = body.cut(ch)
        # отверстие под карбоновый лонжерон (не выходит наружу гондолы)
        body = body.cut(radial_hole(SPAR_D, SPAR_Z, th, R_IN - 3, MOT_R + POD_R - 1.6))
    for k in range(4):  # NACA-заборники между пилонами
        duct = (cq.Workplane("XY").workplane(offset=118.0).center(R_OUT - 3.5, 0).rect(12.0, 18.0)
                .workplane(offset=40.0).center(3.4, 0).rect(5.0, 6.0).loft(ruled=True))
        body = body.cut(duct.rotate((0, 0, 0), (0, 0, 1), 90.0 * k))
    for k in range(4):
        body = body.cut(radial_hole(3.4, 4.0, 90.0 * k, R_IN - 1, R_OUT + 1))
    return largest(body)


# ----------------------------------------------------------------- 02 средняя секция
Z_FLOOR = Z_TAIL_TOP + COLLAR_LEN


def mid_section():
    body = ring(R_OUT, R_IN, Z_TAIL_TOP, Z_MID_TOP)
    body = body.union(ring(R_IN + 0.1, COLLAR_R, Z_TAIL_TOP, Z_FLOOR))
    cone = (cq.Workplane("XZ").polyline([(COLLAR_R, Z_FLOOR), (R_IN + 0.1, Z_FLOOR),
                                          (R_IN + 0.1, Z_FLOOR + 9.6), (38.0, Z_FLOOR)])
            .close().revolve(360, (0, 0, 0), (0, 1, 0)))
    body = body.union(cone).cut(female_cuts(Z_TAIL_TOP, +1)).union(male_spigot(Z_MID_TOP, +1))
    return largest(body)


# ----------------------------------------------------------------- 03 нос
def ogive_r(d):
    rho = (R_OUT ** 2 + NOSE_OGIVE ** 2) / (2 * R_OUT)
    return max(math.sqrt(max(rho ** 2 - d ** 2, 0)) + R_OUT - rho, 0.0)


def _nose_trunc():
    lo, hi = 0.0, NOSE_OGIVE
    for _ in range(60):
        m = (lo + hi) / 2
        if ogive_r(m) > NOSE_TIP_R:
            lo = m
        else:
            hi = m
    return lo


NOSE_LEN = _nose_trunc()
L_TOTAL = Z_MID_TOP + NOSE_LEN
Z_CAM_FRONT = L_TOTAL - WINDOW_T - 0.2 - 1.2    # лицевая грань камеры (упор 1.2 мм перед окном)
PITOT_D1 = NOSE_LEN - 34.0                       # корень пилончика (от основания носа)
PITOT_H = 17.0                                   # вылет пилончика над поверхностью


def _revolve_profile(pts):
    return cq.Workplane("XZ").polyline(pts).close().revolve(360, (0, 0, 0), (0, 1, 0))


def pitot_geometry():
    """точки пилончика ПВД (в плоскости XZ, сторона −X)"""
    z1 = Z_MID_TOP + PITOT_D1
    r1 = ogive_r(PITOT_D1)
    chord = 14.0
    r2 = ogive_r(PITOT_D1 + chord)
    xo = r1 + PITOT_H                                # внешняя кромка (по модулю)
    up = PITOT_H + 3.0                               # подъём нижней кромки ≥ вылета -> свес ≤45°
    return z1, r1, r2, chord, xo, up


def nose_cone():
    n = 160
    pts = [(ogive_r(NOSE_LEN * i / n), Z_MID_TOP + NOSE_LEN * i / n) for i in range(n + 1)]
    outer = _revolve_profile([(0, Z_MID_TOP)] + pts + [(0, L_TOTAL)])
    # пилончик ПВД (до вырезания полости)
    z1, r1, r2, chord, xo, up = pitot_geometry()
    poly = [(-(r1 - 2.5), z1), (-(r2 - 2.5), z1 + chord), (-xo, z1 + chord + up), (-xo, z1 + up)]
    strut = cq.Workplane("XZ").polyline(poly).close().extrude(4.0, both=True)
    zc = z1 + up
    clamp = cyl(4.6, zc, zc + chord + 2, -xo, 0).union(
        cq.Workplane("XY").add(cq.Solid.makeCone(0.01, 4.6, 4.6, cq.Vector(-xo, 0, zc - 4.6), cq.Vector(0, 0, 1))))
    outer = outer.union(strut).union(clamp)
    # полость: смещённая оживальная поверхность до зоны камеры, затем конус 45° и карман камеры
    d_cav_end = NOSE_LEN - CAM_D - 8.0
    ipts = []
    for i in range(n + 1):
        d = d_cav_end * i / n
        ipts.append((ogive_r(d) - NOSE_WALL, Z_MID_TOP + d))
    r_end, z_end = ipts[-1]
    cav = _revolve_profile([(0, Z_MID_TOP - 1), (COLLAR_R, Z_MID_TOP - 1)] + ipts[1:] + [(0, z_end + r_end)])
    body = outer.cut(cav)
    # муфта байонета
    body = body.union(ring(R_OUT - 0.6, COLLAR_R, Z_MID_TOP, Z_MID_TOP + COLLAR_LEN)).cut(female_cuts(Z_MID_TOP, +1))
    # карман камеры (сквозной к окну), гнездо окна, пазы M2 под боковые винты камеры
    pocket = box(CAM_H + 0.4, CAM_W + 0.4, CAM_D + 14, 0, 0, Z_CAM_FRONT - (CAM_D + 14) / 2 + 0.01)
    body = body.cut(pocket).cut(box(CAM_H - 4, CAM_W - 4, 10, 0, 0, L_TOTAL))
    body = body.cut(cyl(WINDOW_D / 2 + 0.2, L_TOTAL - WINDOW_T - 0.2, L_TOTAL + 1))
    zs = Z_CAM_FRONT - CAM_D / 2
    for sy in (1, -1):
        body = body.cut(box(2.3, 30, 8, 0, sy * 20, zs))      # вертикальный паз M2
    # ПВД: отверстие в зажиме и канал для силиконовых трубок внутри пилончика
    body = body.cut(cyl(PITOT_D / 2 + 0.15, zc - 6, zc + chord + 3, -xo, 0))
    body = body.cut(rod(4.5, (-xo, 0, zc - 3), (-(r1 - 5), 0, z1 + 1.5)))
    return largest(body)


# ----------------------------------------------------------------- 04 кассета ESC, 05 рамка CAP
POST = (ESC_W / 2 - 4.0, ESC_S + 3.5)
POST_HOLE = POST[1] - 2.0
Z_CAGE_TOP = 9.0 + ESC_L + 1.0


def esc_cage():
    c = ring(R_IN - 0.3, 41.0, 0, 8)
    for k in range(4):
        c = c.union(box(30.0, 8.0, 5.0, 30, 0, 2.5).rotate((0, 0, 0), (0, 0, 1), 45 + 90 * k))
    w = POST[1] - POST[0]
    for sx in (1, -1):
        for sy in (1, -1):
            c = c.union(box(w, w, Z_CAGE_TOP, sx * sum(POST) / 2, sy * sum(POST) / 2, Z_CAGE_TOP / 2))
    for sx in (1, -1):
        for sy in (1, -1):
            sl = ESC_W / 2 + 0.3 - (POST[0] - 0.5)              # паз проходит стойку насквозь до кромки платы
            sc = (ESC_W / 2 + 0.3 + POST[0] - 0.5) / 2
            c = c.cut(box(1.9, sl, Z_CAGE_TOP, sx * ESC_S, sy * sc, 9 + Z_CAGE_TOP / 2))
            c = c.cut(box(sl, 1.9, Z_CAGE_TOP, sx * sc, sy * ESC_S, 9 + Z_CAGE_TOP / 2))
            c = c.cut(cyl(1.1, Z_CAGE_TOP - 10, Z_CAGE_TOP + 1, sx * POST_HOLE, sy * POST_HOLE))
    for k in range(4):
        c = c.cut(radial_hole(4.0, 4.0, 90.0 * k, R_IN - 7.5, R_IN + 1))
    return largest(c)


def cap_frame():
    t = 4.0
    f = cq.Workplane("XY").workplane(offset=Z_CAGE_TOP).rect(CAP_SQ, CAP_SQ).extrude(t).edges("|Z").fillet(4)
    f = f.cut(cq.Workplane("XY").workplane(offset=Z_CAGE_TOP - 1).rect(24, 24).extrude(t + 2))
    for sx in (1, -1):
        for sy in (1, -1):
            f = f.cut(cyl(1.4, Z_CAGE_TOP - 1, Z_CAGE_TOP + t + 1, sx * POST_HOLE, sy * POST_HOLE))
            f = f.cut(cyl(1.45, Z_CAGE_TOP - 1, Z_CAGE_TOP + t + 1, sx * 27.5, sy * 27.5))
    for k in range(4):
        f = f.cut(cq.Workplane("XY").workplane(offset=Z_CAGE_TOP - 1).center(24.0, 0)
                  .rect(6, 26).extrude(t + 2).rotate((0, 0, 0), (0, 0, 1), 90 * k))
    return largest(f)


# ----------------------------------------------------------------- 06 ложемент АКБ
Z_BAT0 = Z_FLOOR + 6.0


def battery_cradle():
    r = SPIG_RI - 0.8
    base = cq.Workplane("XY").workplane(offset=Z_BAT0).circle(r).extrude(3)
    base = base.cut(cyl(10, Z_BAT0 - 1, Z_BAT0 + 4))
    for sy in (1, -1):
        base = base.cut(box(40, 8, 5, 0, sy * 37.0, Z_BAT0 + 1.5))
    z0 = Z_BAT0 + 3
    div = box(2.0, BAT_H, BAT_L, 0, 0, z0 + BAT_L / 2)
    for z in (z0 + 25, z0 + BAT_L - 25):
        div = div.cut(box(4, 22, 3, 0, 0, z))
    c = base.union(div)
    for sx in (1, -1):
        for sy in (1, -1):
            c = c.union(box(10, 2.0, 15, sx * (1 + BAT_W - 6), sy * (BAT_H / 2 + 1.0), z0 + 7.5))
    return largest(c)


# ----------------------------------------------------------------- 07 салазки электроники
Z_SLED0 = Z_BAT0 + 3 + BAT_L + 1.0
SLED_Z0 = Z_SLED0 + 3                  # низ пластины
FC_ZC = SLED_Z0 + 32                   # центр крепежа 30.5 (FC с −X, FCHUB с +X)
TONGUE_Z0 = SLED_Z0 + 90
TONGUE_H, TONGUE_W = 66.0, 40.0
GNSS_ZC = TONGUE_Z0 + 24               # центр GNSS на +X
VTX_ZC = TONGUE_Z0 + 30                # VTX на −X


def avionics_sled():
    r = SPIG_RI - 0.8
    s = cq.Workplane("XY").workplane(offset=Z_SLED0).circle(r).extrude(3)
    for sy in (1, -1):
        s = s.cut(box(30, 14, 5, 0, sy * 30, Z_SLED0 + 1.5))
    s = s.union(box(3.0, 80.0, 90.0, 0, 0, SLED_Z0 + 45))
    s = s.union(box(3.0, TONGUE_W, TONGUE_H, 0, 0, TONGUE_Z0 + TONGUE_H / 2))
    for sy in (1, -1):
        s = s.union(box(16, 2.5, 30, 0, sy * 39, SLED_Z0 + 15))

    def hole(d, y, z):
        return cq.Workplane("YZ").workplane(offset=-5).center(y, z).circle(d / 2).extrude(10)
    for sy in (1, -1):
        for sz in (1, -1):
            s = s.cut(hole(3.2, sy * 15.25, FC_ZC + sz * 15.25))        # FC / FCHUB 30.5 M3
            s = s.cut(hole(3.2, sy * 15.25, GNSS_ZC + sz * 15.25))      # GNSS 30.5 M3
    # прорези под стяжки: VTX, приёмник ELRS, датчик воздушной скорости
    for z in (VTX_ZC - 16, VTX_ZC + 16, SLED_Z0 + 62, SLED_Z0 + 82):
        for sy in (1, -1):
            s = s.cut(box(10, 3.5, 2.2, 0, sy * 12, z))
    s = s.cut(box(10, 14, 18, 0, 0, SLED_Z0 + 14))                       # окно для жгута
    return largest(s)


# ----------------------------------------------------------------- 08 стартовый стол
def launch_pad():
    h, wall = 12.0, 2.5
    parts = [ring(36, 26, -h, -h + 6)]
    for th in THETAS:
        x, y = pod_xy(th)
        parts.append(cyl(POD_R + 0.6 + wall, -h, 0, x, y))
        parts.append(box(MOT_R - 30, 12, 6, (MOT_R - 30) / 2 + 30, 0, -h + 3).rotate((0, 0, 0), (0, 0, 1), th))
    p = union_all(parts)
    for th in THETAS:
        x, y = pod_xy(th)
        p = p.cut(cyl(POD_R + 0.6, -h + 3, 1, x, y))
    return largest(p)


# ----------------------------------------------------------------- макеты покупных компонентов
def _prop(x, y, z, ccw):
    hub = cyl(7, z, z + 8, x, y).cut(cyl(2.6, z - 1, z + 9, x, y))
    blades = [hub]
    for k in range(3):
        b = (cq.Workplane("YZ", origin=(7, 0, 0)).rect(14, 2.2).workplane(offset=PROP_D / 2 - 9).rect(7, 1.0)
             .loft(ruled=True))
        pitch = 28 if not ccw else -28
        b = b.rotate((0, 0, 0), (1, 0, 0), pitch).translate((0, 0, z + 4)).rotate((0, 0, 0), (0, 0, 1), 120 * k + 15)
        blades.append(b.translate((x, y, 0)))
    return union_all(blades)


def dummies():
    """Макеты: id -> (тело). Метаданные — в META."""
    d = {}
    zm = POD_LEN
    mot_base, mot_bell, props = [], [], []
    for i, th in enumerate(THETAS):
        x, y = pod_xy(th)
        mot_base.append(cyl(MOT_DIA / 2, zm, zm + 8, x, y))
        mot_bell.append(cyl(MOT_DIA / 2, zm + 8.5, zm + 38, x, y).union(cyl(2.5, zm + 38, zm + MOT_LEN, x, y)))
        props.append(_prop(x, y, zm + 39, ccw=(i % 2 == 1)))
    d["motor_stators"] = union_all(mot_base)
    d["motor_bells"] = union_all(mot_bell)
    d["props"] = union_all(props)
    # фазные провода (по 3 провода 14 AWG, показаны жгутом) через каналы пилонов
    d["phase_wires"] = union_all([rod(3.4, (31 * math.cos(math.radians(th)), 31 * math.sin(math.radians(th)), sum(WIRE_CH_Z) / 2),
                                       (*pod_xy(th), sum(WIRE_CH_Z) / 2)) for th in THETAS])
    d["spars"] = union_all([rod(3.0, (R_IN - 2) * cq.Vector(math.cos(math.radians(th)), math.sin(math.radians(th)), 0)
                                + cq.Vector(0, 0, SPAR_Z),
                                (MOT_R + POD_R - 2.2) * cq.Vector(math.cos(math.radians(th)), math.sin(math.radians(th)), 0)
                                + cq.Vector(0, 0, SPAR_Z)) for th in THETAS])
    # ESC x4: плата + 6 MOSFET + MCU
    escs = []
    for k in range(4):
        e = box(1.6, ESC_W, ESC_L, ESC_S, 0, 9 + ESC_L / 2)
        for i in range(3):
            for j in range(2):
                e = e.union(box(2.3, 9.9, 11.7, ESC_S + 0.8 + 1.15, -5.5 + 11 * j, 9 + 12 + 18 * i))
        e = e.union(box(1.2, 7, 7, ESC_S + 0.8 + 0.6, 0, 9 + ESC_L - 8))
        escs.append(e.rotate((0, 0, 0), (0, 0, 1), 90 * k))
    d["escs"] = union_all(escs)
    zc = Z_CAGE_TOP + 4 + 8
    cb = box(CAP_SQ, CAP_SQ, 1.6, 0, 0, zc + 0.8)
    for sx in (1, -1):
        for sy in (1, -1):
            cb = cb.union(cyl(6.3, zc + 1.6, zc + 1.6 + 25, sx * 14, sy * 14))
    cb = cb.union(box(7, 6, 2.5, 0, 24, zc + 2.8)).union(box(7, 6, 2.5, 0, -24, zc + 2.8))
    d["cap_board"] = cb
    z0 = Z_BAT0 + 3
    d["lipo_a"] = box(BAT_W, BAT_H, BAT_L, -(1 + BAT_W / 2), 0, z0 + BAT_L / 2)
    d["lipo_b"] = box(BAT_W, BAT_H, BAT_L, (1 + BAT_W / 2), 0, z0 + BAT_L / 2)
    d["power_leads"] = rod(5.0, (-5, 0, z0 - 1), (-5, 0, zc + 27)).union(rod(5.0, (5, 0, z0 - 1), (5, 0, zc + 27)))
    # салазки: FC (−X), FCHUB (+X), VTX (−X, язык), GNSS (+X, язык), ELRS, датчик воздушной скорости
    so = 1.5 + 5.0
    d["fc"] = box(1.6, FC_SQ, FC_SQ, -(so + 0.8), 0, FC_ZC).union(box(1.4, 14, 14, -(so + 2.3), 0, FC_ZC))
    d["fchub"] = (box(1.6, FCHUB_W, FCHUB_H, so + 0.8, 0, FC_ZC)
                  .union(box(4, 12, 20, so + 3.6, -14, FC_ZC)).union(box(3, 10, 8, so + 3.1, 14, FC_ZC + 12)))
    d["vtx"] = box(9, 30, 30, -(1.5 + 2 + 4.5), 0, VTX_ZC)
    d["gnss"] = box(GNSS_T - 4, GNSS_SQ, GNSS_SQ, so + 1 + (GNSS_T - 4) / 2, 0, GNSS_ZC).union(
        box(4, 25, 25, so + 1 + GNSS_T - 2, 0, GNSS_ZC))
    d["elrs_rx"] = box(3, 13, 20, -(1.5 + 1.5 + 1.5), 0, SLED_Z0 + 72).union(rod(1.0, (-4.5, 0, SLED_Z0 + 82), (-4.5, -17, SLED_Z0 + 95))).union(rod(1.0, (-4.5, -17, SLED_Z0 + 95), (-4.5, -17, SLED_Z0 + 130)))
    d["airspeed"] = box(4, 20, 26, 1.5 + 1 + 2, 0, SLED_Z0 + 72)
    # камера O4 Pro + объектив; окно; ПВД
    cam = box(CAM_H, CAM_W, CAM_D - 5.5, 0, 0, Z_CAM_FRONT - 5.5 - (CAM_D - 5.5) / 2)
    cam = cam.union(cyl(7, Z_CAM_FRONT - 5.5, Z_CAM_FRONT))
    d["camera"] = cam
    d["window"] = cyl(WINDOW_D / 2, L_TOTAL - WINDOW_T, L_TOTAL)
    z1, r1, r2, chord, xo, up = pitot_geometry()
    zc2 = z1 + up
    d["pitot"] = rod(PITOT_D, (-xo, 0, zc2 - 6), (-xo, 0, L_TOTAL + 35))
    return d


# ----------------------------------------------------------------- метаданные для просмотрщика
# id: (подпись UK, цвет, группа разборки, описание)
META = {
    "01_tail_section_PA6-CF": ("Хвіст: пілони + гондоли", "#2b2d31", "tail", "PA6-CF. Чотири X-пілони з каналами для фазних дротів і отворами під карбонові лонжерони, NACA-забірники обдуву ESC, вихлоп через хвіст."),
    "02_mid_section_PA6-CF": ("Середня секція", "#34373d", "mid", "PA6-CF. Знизу байонетна муфта і полиця під ложемент, зверху хвостовик байонета."),
    "03_nose_cone_PETG-clear": ("Ніс з вікном камери", "#9fd3ff", "nose", "Прозорий PETG без вуглеволокна (GNSS і радіо). Плоске вікно з полікарбонату 1 мм, кишеня камери O4 Pro, пілончик ПВД знизу."),
    "04_esc_cage_PA6-CF": ("Касета ESC", "#6b7280", "cage", "PA6-CF. Квадратний тунель з 4 ESC у пазах стійок, кільце кріпиться 4 гвинтами M3 у хвості."),
    "05_cap_frame_PA6-CF": ("Рамка плати конденсаторів", "#9ca3af", "cage", "PA6-CF. Закриває касету зверху і тримає плату конденсаторів на стійках 8 мм."),
    "06_battery_cradle_PETG": ("Ложемент АКБ", "#f59e0b", "bat", "PA/ASA або PETG. Дві комірки під 6S, перегородка з прорізами під липучку."),
    "07_avionics_sled_PETG": ("Салазки електроніки", "#fb923c", "sled", "PA або ASA. FC і FCHUB на спільних отворах 30,5 з двох боків, на «язиці» — VTX і GNSS."),
    "08_launch_pad_PETG": ("Стартовий стіл", "#a3a3a3", "pad", "PETG. Чотири чашки під гондоли: апарат стоїть рівно і не перекидається потоком від гвинтів."),
    "ref_motor_stators": ("Мотори: статор", "#3f3f46", "prop", "T-Motor Velox V3115 900KV, Ø37,2×51,1 мм, 113 г, 3–12S, пік 83 А / 10 с."),
    "ref_motor_bells": ("Мотори: дзвін", "#c0262d", "prop", "Обертовий дзвін 12N14P. Вал 5 мм під гайку пропелера."),
    "ref_props": ("Пропелери 6″", "#cbd5e1", "prop", "Трилопатеві 6″, 2 CW + 2 CCW. Потрібен великий крок (~11–12″): на ~35 тис. об/хв кінчик іде на ~0,94 Маха."),
    "ref_phase_wires": ("Фазні дроти", "#b45309", "tail", "3 × 14 AWG на мотор, проходять каналами всередині пілонів."),
    "ref_spars": ("Карбонові лонжерони Ø3", "#111827", "tail", "Пруток Ø3×~110 мм крізь пілон і обидві стінки гондоли: жорсткість і живучість при падінні."),
    "ref_escs": ("4 × ESC APD 120F3[X] V2", "#15803d", "cage", "12S, 120 А тривало / 200 А пік на мотор. 6 MOSFET на плату, обдув через NACA-забірники."),
    "ref_cap_board": ("Плата конденсаторів", "#16a34a", "cage", "4 × low-ESR 63–100 В (разом 1500–2000 мкФ), TVS SMDJ58A, розрядний резистор. Гасить пульсації сотень ампер."),
    "ref_lipo_a": ("6S LiPo №1", "#2563eb", "bat", "6S ~2200 мА·год, реальна віддача ≥300 А. З'єднані послідовно: 12S."),
    "ref_lipo_b": ("6S LiPo №2", "#1d4ed8", "bat", "Другий пакет. У послідовному з'єднанні через кожен іде весь струм."),
    "ref_power_leads": ("Силові дроти 8 AWG", "#dc2626", "bat", "Від АКБ до плати конденсаторів, роз'єм AS150U або QS8. XT90 тут не годиться."),
    "ref_fc": ("Польотний контролер H743", "#22c55e", "sled", "Matek H743 (V4) або будь-який H743 з CAN і чорною скринькою. ArduPilot, кріплення 30,5."),
    "ref_fchub": ("Плата живлення FCHUB-12S V2", "#4ade80", "sled", "Matek FCHUB-12S V2: вхід 8–60 В, датчик струму 440 А, BEC 5 В і 12 В."),
    "ref_vtx": ("Відеопередавач O4 Air Unit Pro", "#0ea5e9", "sled", "DJI O4 Air Unit Pro: запис 4K на борту. Габарит модуля тут умовний, звірте з виробом."),
    "ref_gnss": ("GNSS Matek M9N-G4-3100", "#86efac", "sled", "NEO-M9N 25 Гц + компас RM3100 + STM32G474, DroneCAN. 36×36×12 мм, кріплення 30,5. Антена дивиться в бік +X («верх»)."),
    "ref_elrs_rx": ("Приймач ELRS", "#facc15", "sled", "Антена виводиться в прозорий ніс, подалі від вуглеволокна."),
    "ref_airspeed": ("Датчик швидкості ±5 psi", "#a78bfa", "sled", "Honeywell SSC ±5 psi або MS4525DO у виконанні 5 psi. Сенсор на 1 psi впирається в ~100 м/с."),
    "ref_camera": ("Камера O4 Air Unit Pro", "#e5e7eb", "nose", "25,6×20×23,3 мм, 1/1,3″, до 4K/120 к/с. Кріплення двома гвинтами M2 крізь стінку носа."),
    "ref_window": ("Вікно 1 мм PC", "#bae6fd", "nose", "Плоский диск з полікарбонату Ø33,6×1 мм на клею в гнізді носа."),
    "ref_pitot": ("Трубка Прандтля Ø4", "#d4a373", "nose", "Повний і статичний тиск. Винесена на пілончику з-під носа вперед, поза примежовий шар."),
}

PARTS = {
    "01_tail_section_PA6-CF": tail_section,
    "02_mid_section_PA6-CF": mid_section,
    "03_nose_cone_PETG-clear": nose_cone,
    "04_esc_cage_PA6-CF": esc_cage,
    "05_cap_frame_PA6-CF": cap_frame,
    "06_battery_cradle_PETG": battery_cradle,
    "07_avionics_sled_PETG": avionics_sled,
    "08_launch_pad_PETG": launch_pad,
}

if __name__ == "__main__":
    here = os.path.dirname(os.path.abspath(__file__))
    for sub in ("stl", "step"):
        os.makedirs(os.path.join(here, sub), exist_ok=True)
    print(f"L_TOTAL = {L_TOTAL:.1f} мм, нос {NOSE_LEN:.1f} мм")
    built = {}
    for name, fn in PARTS.items():
        w = fn()
        built[name] = w
        cq.exporters.export(w, os.path.join(here, "step", name + ".step"))
        cq.exporters.export(w, os.path.join(here, "stl", name + ".stl"), tolerance=0.03, angularTolerance=0.1)
        bb = w.val().BoundingBox()
        print(f"{name:32s} V={w.val().Volume()/1000:7.1f} cm3  bbox {bb.xlen:6.1f} x {bb.ylen:6.1f} x {bb.zlen:6.1f}  "
              f"solids={len(w.solids().vals())} valid={w.val().isValid()}")
    assy = cq.Assembly(name="speed_quad_v3")
    for name, w in built.items():
        assy.add(w, name=name, color=cq.Color(META[name][1]))
    for name, w in dummies().items():
        assy.add(w, name="ref_" + name, color=cq.Color(META["ref_" + name][1]))
        cq.exporters.export(w, os.path.join(here, "stl", "ref_" + name + ".stl"), tolerance=0.1, angularTolerance=0.3)
    assy.export(os.path.join(here, "step", "00_assembly.step"))
    print("ok")
