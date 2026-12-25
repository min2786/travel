#!/usr/bin/env python3
"""역 사이 시간표(subway-<도시>.json)를 엔진이 읽는 파일(src/masterplan/rail.ts)로 옮겨요.
   쓰는 법: python3 -I scripts/build-rail.py <json 폴더> <시간표 날짜>"""
import json, sys, pathlib
src, day = pathlib.Path(sys.argv[1]), sys.argv[2]
out = ['/**', ' * 역과 역 사이 걸리는 시간 (scripts/build-rail.py 가 만든 파일이라 직접 고치지 않아요).',
       ' * st: [역 이름, 위도, 경도, 출입구에서 승강장까지 분] · m: 역 두 곳마다 한 글자 (글자 코드 - 48 = 분). 기다리고, 타고, 갈아타는 시간이 들어 있어요.',
       ' * 열차 시각표로 계산한 값이에요: 서울(공공데이터포털 15098251, 2026-09-01 · 시각표가 없는 노선은 서울교통공사 누리집), 부산(15082980, 2026-07-22 · 동해선 15050100), 대구(15065526 등, 2024-10-07).',
       ' * 역 위치는 국가철도공단·서울시 자료이고, 대구와 부산김해경전철은 © OpenStreetMap 기여자(ODbL) 자료예요.', ' */',
       'export interface RailTable {', '  st: [string, number, number, number][];', '  m: string;',
       '  /** 붐비는 시간(7~9시, 18~20시)과 밤(21시 뒤)에 더하거나 빼는 분 */', '  peak: number;', '  eve: number;', '}',
       f"export const RAIL_DATE = '{day}';", 'export const RAIL: Record<string, RailTable> = {']
for c in ('seoul', 'busan', 'daegu'):
    d = json.loads((src / f'subway-{c}.json').read_text())
    n = len(d['st'])
    assert len(d['m']) == n * (n - 1) // 2, c
    assert all(48 < ord(x) < 48 + 200 for x in d['m']), c
    out.append(f"  {c}: {{ peak: {d['peakDiff']}, eve: {d['eveDiff']}, st: {json.dumps(d['st'], ensure_ascii=False, separators=(',', ':'))}, m: {json.dumps(d['m'], ensure_ascii=False)} }},")
out.append('};')
pathlib.Path('src/masterplan/rail.ts').write_text('\n'.join(out) + '\n')
print('역', {c: len(json.loads((src / f'subway-{c}.json').read_text())['st']) for c in ('seoul', 'busan', 'daegu')})
