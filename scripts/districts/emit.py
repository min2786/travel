import json, sys
d = json.load(open(sys.argv[1]))
o = ['/* eslint-disable */',
 '/**',
 ' * 지역구 경계 (자동 생성 · 손으로 고치지 마세요). 만든 방법: docs/districts.md',
 ' * 본 데이터는 통계청 통계지리정보서비스(SGIS, https://sgis.kostat.go.kr)에서 공공누리 제1유형으로 개방한 행정동 경계를',
 ' * 가공한 것이며(가공: vuski/admdongkor, https://github.com/vuski/admdongkor), CC BY 4.0으로 배포됩니다.',
 ' * 시점 2026-10-01 · 단순화 · 좌표 = 화면용 (가로 w 기준 정수, 위가 북쪽). 대구 군위군은 시내에서 멀어 뺐어요.',
 ' */',
 'export interface Shape { w: number; h: number; box: [number, number, number, number]; d: Record<string, { r: number[][]; l: [number, number] }> }',
 'export const SHAPES: Record<string, Shape> = {']
for city, v in d.items():
    o.append(f'  {city}: {{ w: {v["w"]}, h: {v["h"]}, box: {json.dumps(v["box"])}, d: {{')
    for ds in v['districts']:
        rings = [[c for p in r for c in p] for r in ds['rings']]
        o.append(f'    {json.dumps(ds["id"])}: {{ r: {json.dumps(rings, separators=(",", ":"))}, l: {json.dumps(ds["lab"])} }},')
    o.append('  } },')
o.append('};')
open(sys.argv[2], 'w').write('\n'.join(o) + '\n')
