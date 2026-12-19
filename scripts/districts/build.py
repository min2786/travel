import json, math, sys
import pyarrow.parquet as pq
from shapely import wkb
from shapely.ops import unary_union, polylabel
from shapely.geometry import MultiPolygon, Polygon

sgg = pq.read_table('/tmp/geo/sgg.parquet').to_pydict()
emd = pq.read_table('/tmp/geo/emd.parquet').to_pydict()

cities = {}
def add(city, did, geom):
    cities.setdefault(city, []).append((did, geom))

SIDO = {'11': 'seoul', '27': 'daegu', '26': 'busan'}
for i, cd in enumerate(sgg['sidocd']):
    if cd in SIDO:
        if sgg['sggcd'][i] == '27720':  # 군위군: 시내에서 멀고 커서 빼요
            continue
        add(SIDO[cd], sgg['sggcd'][i], wkb.loads(sgg['geometry'][i]))

GJ = {
  'gj-center': ['황남동','황오동','성건동','월성동','선도동'],
  'gj-north': ['용강동','황성동','동천동'],
  'gj-bomun': ['보덕동','천북면'],
  'gj-bulguk': ['불국동'],
  'gj-sea': ['감포읍','문무대왕면','양남면'],
  'gj-angang': ['안강읍','강동면','현곡면'],
  'gj-west': ['건천읍','서면','산내면'],
  'gj-south': ['내남면','외동읍'],
}
inv = {n: k for k, v in GJ.items() for n in v}
parts = {}
for i in range(len(emd['geometry'])):
    if emd['sggnm'][i] == '경주시' and emd['sidonm'][i] == '경상북도':
        parts.setdefault(inv[emd['emdnm'][i]], []).append(wkb.loads(emd['geometry'][i]))
for k in GJ:
    add('gyeongju', k, unary_union(parts[k]).buffer(0.0003).buffer(-0.0003))

W = 1000
out = {}
for city, items in cities.items():
    allg = unary_union([g for _, g in items])
    minx, miny, maxx, maxy = allg.bounds
    lat0 = (miny + maxy) / 2
    kx = math.cos(math.radians(lat0))
    sc = W / ((maxx - minx) * kx)
    H = round((maxy - miny) * sc)
    tol = 0.0007 if city != 'gyeongju' else 0.0012
    ds = []
    for did, g in items:
        g = g.simplify(tol, preserve_topology=True)
        polys = list(g.geoms) if isinstance(g, MultiPolygon) else [g]
        polys = [p for p in polys if p.area > (g.area * 0.02)]
        rings = []
        for p in polys:
            pts = [(round((x - minx) * kx * sc), round((maxy - y) * sc)) for x, y in p.exterior.coords]
            dd = []
            for q in pts:
                if not dd or dd[-1] != q: dd.append(q)
            rings.append(dd[:-1] if dd[0] == dd[-1] else dd)
        big = max(polys, key=lambda p: p.area)
        lp = polylabel(big, tolerance=0.0005)
        ds.append({'id': did, 'rings': rings, 'lab': [round((lp.x - minx) * kx * sc), round((maxy - lp.y) * sc)]})
    out[city] = {'w': W, 'h': H, 'box': [round(minx, 5), round(miny, 5), round(maxx, 5), round(maxy, 5)], 'districts': ds}
json.dump(out, open(sys.argv[1], 'w'), separators=(',', ':'))
for c, v in out.items(): print(c, v['h'], len(v['districts']), sum(len(r) for d in v['districts'] for r in d['rings']))
