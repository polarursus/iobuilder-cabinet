#!/usr/bin/env python3
# Builds the orthophoto texture levels of a project's rendered surroundings from the tiles it lists
# (scenery.js ortho): square tiles in UTM (JPEG 2000, red, green, blue and a fourth band that is
# left out), mosaicked and resampled into the site's local east-north plane (the tangent plane of
# engine/osm-site.js and tools/terrain-build.js) as square levels centred on the site point, each
# level a JPEG of size x size pixels over +-half metres, row 0 at the north edge. The map from the
# plane to UTM is fitted as one affine per level (its largest residual is reported and stored);
# coarser levels are box-reduced from the mosaic first so they do not alias.
# Output beside the tiles' folder: <name>.json (header) and <name>-<level>.jpg.
# Usage: python3 -I tools/ortho-build.py [projects/<id>]   (the tiles stay in raw/, out of git)
import json
import math
import os
import subprocess
import sys
from datetime import datetime, timezone

from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EARTH = 6378137.0


def scenery(project):
    js = ("global.window = global; require(process.argv[1]); const S = Wiring.scenery;"
          "process.stdout.write(JSON.stringify({ location: S.location, ortho: S.ortho || null }));")
    out = subprocess.run(['node', '-e', js, os.path.join(ROOT, project, 'scenery.js')],
                         check=True, capture_output=True, text=True, cwd=ROOT).stdout
    return json.loads(out)


def utm(lat, lon, zone):
    """ETRS89 (GRS80) latitude and longitude to UTM easting and northing in a zone."""
    a = 6378137.0
    f = 1 / 298.257222101
    k0 = 0.9996
    e2 = f * (2 - f)
    ep2 = e2 / (1 - e2)
    phi = math.radians(lat)
    lam = math.radians(lon)
    lamc = math.radians(zone * 6 - 183)
    n = a / math.sqrt(1 - e2 * math.sin(phi) ** 2)
    t = math.tan(phi) ** 2
    c = ep2 * math.cos(phi) ** 2
    A = math.cos(phi) * (lam - lamc)
    e4 = e2 * e2
    e6 = e4 * e2
    m = a * ((1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * math.sin(2 * phi)
             + (15 * e4 / 256 + 45 * e6 / 1024) * math.sin(4 * phi) - (35 * e6 / 3072) * math.sin(6 * phi))
    E = 500000 + k0 * n * (A + (1 - t + c) * A ** 3 / 6 + (5 - 18 * t + t * t + 72 * c - 58 * ep2) * A ** 5 / 120)
    N = k0 * (m + n * math.tan(phi) * (A * A / 2 + (5 - t + 9 * c + 4 * c * c) * A ** 4 / 24
                                       + (61 - 58 * t + t * t + 600 * c - 330 * ep2) * A ** 6 / 720))
    return E, N


def solve3(m, v):
    """Solves the 3 x 3 system m x = v (Cramer)."""
    def det(q):
        return (q[0][0] * (q[1][1] * q[2][2] - q[1][2] * q[2][1]) - q[0][1] * (q[1][0] * q[2][2] - q[1][2] * q[2][0])
                + q[0][2] * (q[1][0] * q[2][1] - q[1][1] * q[2][0]))
    d = det(m)
    out = []
    for k in range(3):
        q = [row[:] for row in m]
        for i in range(3):
            q[i][k] = v[i]
        out.append(det(q) / d)
    return out


def fit(half, lat0, lon0, zone):
    """Least-squares affine from local (E, N) m to UTM over +-half; returns rows and max residual."""
    kE = math.radians(1) * EARTH * math.cos(math.radians(lat0))
    kN = math.radians(1) * EARTH
    pts = []
    for i in range(11):
        for j in range(11):
            e = -half + 2 * half * i / 10
            n = -half + 2 * half * j / 10
            pts.append((e, n, utm(lat0 + n / kN, lon0 + e / kE, zone)))
    rows = []
    for k in range(2):
        ata = [[0.0] * 3 for _ in range(3)]
        atb = [0.0] * 3
        for e, n, u in pts:
            x = (e, n, 1.0)
            for r in range(3):
                atb[r] += x[r] * u[k]
                for s in range(3):
                    ata[r][s] += x[r] * x[s]
        rows.append(solve3(ata, atb))
    res = max(math.hypot(rows[0][0] * e + rows[0][1] * n + rows[0][2] - u[0], rows[1][0] * e + rows[1][1] * n + rows[1][2] - u[1])
              for e, n, u in pts)
    return rows, res


def main():
    project = sys.argv[1] if len(sys.argv) > 1 else 'projects/lh-mvp'
    sc = scenery(project)
    o = sc['ortho']
    if not o:
        sys.exit(f'{project}/scenery.js has no ortho')
    out_dir = os.path.join(ROOT, os.path.dirname(o['file']))
    raw = os.path.join(out_dir, 'raw')
    name = os.path.splitext(os.path.basename(o['file']))[0]
    size_m = o.get('tileSize', 1000)
    px = o.get('pixel', 0.2)
    zone = o.get('utmZone', 32)
    lat0 = sc['location']['lat']
    lon0 = sc['location']['lon']

    # mosaic: tiles by their lower-left corner on whole metres, row 0 at the north
    e0 = min(t['e'] for t in o['tiles'])
    n1 = max(t['n'] for t in o['tiles']) + size_m
    e1 = max(t['e'] for t in o['tiles']) + size_m
    n0 = min(t['n'] for t in o['tiles'])
    W = round((e1 - e0) / px)
    H = round((n1 - n0) / px)
    mosaic = Image.new('RGB', (W, H))
    for t in o['tiles']:
        im = Image.open(os.path.join(raw, t['file']))
        im = Image.merge('RGB', im.split()[:3])
        expect = round(size_m / px)
        if im.size != (expect, expect):
            sys.exit(f"{t['file']}: {im.size}, expected {expect} x {expect}")
        mosaic.paste(im, (round((t['e'] - e0) / px), round((n1 - (t['n'] + size_m)) / px)))
        im.close()
    print(f'mosaic {W} x {H} px, E {e0}-{e1}, N {n0}-{n1}')

    site = utm(lat0, lon0, zone)
    levels = []
    reduced = {1: mosaic}
    for k, lv in enumerate(o['levels']):
        half = lv['half']
        size = lv['size']
        step = 2 * half / size
        ratio = step / px + 1e-9
        r = 1 if ratio < 2 else (2 if ratio < 4 else 4)
        if r not in reduced:
            reduced[r] = mosaic.reduce(r)
        src = reduced[r]
        sp = px * r
        rows, res = fit(half, lat0, lon0, zone)
        # output (u, v) continuous pixels -> local E, N -> UTM -> source (x, y) continuous pixels
        a, b, c = rows[0]
        d, e, f = rows[1]
        # E = -half + u * step ; N = half - v * step
        ue, ve, ce = a * step, -b * step, a * -half + b * half + c
        un, vn, cn = d * step, -e * step, d * -half + e * half + f
        coeffs = (ue / sp, ve / sp, (ce - e0) / sp, -un / sp, -vn / sp, (n1 - cn) / sp)
        # the level must lie inside the mosaic
        for u, v in ((0, 0), (size, 0), (0, size), (size, size)):
            x = coeffs[0] * u + coeffs[1] * v + coeffs[2]
            y = coeffs[3] * u + coeffs[4] * v + coeffs[5]
            if not (0 <= x <= src.size[0] and 0 <= y <= src.size[1]):
                sys.exit(f'level {k}: corner ({u}, {v}) falls outside the tiles ({x:.0f}, {y:.0f})')
        img = src.transform((size, size), Image.AFFINE, coeffs, resample=Image.BILINEAR)
        fname = f'{name}-{k}.jpg'
        img.save(os.path.join(out_dir, fname), 'JPEG', quality=o.get('quality', 84), optimize=True, progressive=True)
        levels.append({'file': fname, 'half': half, 'size': size, 'pixel': round(step, 5), 'fromPixel': round(sp, 3),
                       'residual': round(res, 3), 'bytes': os.path.getsize(os.path.join(out_dir, fname))})
        print(f'level {k}: +-{half} m, {size} px ({step:.3f} m/px from {sp} m), affine residual {res:.3f} m, '
              f'{levels[-1]["bytes"]} bytes')

    header = {
        'generated': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'site': {'lat': lat0, 'lon': lon0, 'utm': [round(site[0], 2), round(site[1], 2)], 'zone': zone},
        'frame': 'local east-north metres around the site point; row 0 at the north edge',
        'source': 'Hessen DOP20 (HVBG), Datenlizenz Deutschland - Zero - Version 2.0; see SOURCE.txt',
        'tiles': {'e': [e0, e1], 'n': [n0, n1], 'pixel': px},
        'levels': levels,
    }
    with open(os.path.join(out_dir, f'{name}.json'), 'w') as fh:
        json.dump(header, fh, indent=1)
        fh.write('\n')
    print(f'site point UTM {site[0]:.2f} {site[1]:.2f}')


if __name__ == '__main__':
    main()
