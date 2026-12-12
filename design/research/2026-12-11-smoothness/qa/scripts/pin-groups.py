"""S13: how many phone-map pins overlap, and how many markers remain when pins closer than
GAP px share one (greedy, anchored on a real pin, in id order). Read-only GET of /api/resources.
Phone Map side: 390x450 px view centred on downtown (39.0997,-94.5786), Leaflet's default 256 px tiles."""
import json, math, time, urllib.request
d = json.load(urllib.request.urlopen('https://checkpointkc.com/api/resources'))
spots = {}
for r in sorted(d, key=lambda r: r['id']):   # C4e groups in id order; the API's order is different
    if r['latitude'] is None or r['longitude'] is None: continue
    la, ln = float(r['latitude']), float(r['longitude'])
    spots.setdefault((f'{la:.4f}', f'{ln:.4f}'), [la, ln, []])[2].append(r)   # MapView.js clusterKey
def px(la, ln, z):
    s = 256 * 2**z
    return (ln + 180) / 360 * s, (1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * s
W, H, GAP = 390, 450, 40
print(len(d), 'records,', sum(len(s[2]) for s in spots.values()), 'on the map at', len(spots), 'spots;',
      sum(len(s[2]) > 1 for s in spots.values()), 'spots hold more than one place')
for z in (11, 12, 13, 14, 15, 16, 18):
    cx, cy = px(39.0997, -94.5786, z)
    P = [px(s[0], s[1], z) for s in spots.values()]
    inview = lambda p: abs(p[0] - cx) < W / 2 and abs(p[1] - cy) < H / 2
    V = [p for p in P if inview(p)]
    # markers are 32 px squares, so spacing is the larger of dx and dy, not the straight-line distance
    box = lambda a, b: max(abs(a[0] - b[0]), abs(a[1] - b[1]))
    near = lambda g: sum(any(q is not p and box(p, q) < g for q in V) for p in V)
    G = []
    for p in P:
        if not any(box(p, g) < GAP for g in G): G.append(p)
    print(f'zoom {z}: {len(V)} pins in view; {near(32)} overlap another 32 px pin; {near(24)} have a centre within 24 px; {sum(map(inview, G))} markers in view when grouped at {GAP} px')
