// 관리자 "데이터" 탭의 장소 목록. 도시를 통째로 받지 않고, 서버가 찾은 결과를 50곳씩 받아요.
// 고치기 창·후기·수정 기록은 index.html 의 것을 그대로 써요 (줄에 붙은 data-pid, data-dv 를 index.html 이 받아 처리해요).
import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider, keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useWindowVirtualizer } from '@tanstack/react-virtual';

const SIZE = 50;
// 다시 시도는 index.html 의 fetchAgain 이 이미 해요
const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30e3, gcTime: 5 * 60e3, refetchOnWindowFocus: false, refetchOnReconnect: false } } });
const n = (x) => Number(x || 0).toLocaleString();
const Dash = () => <span className="mut">-</span>;

function Row({ p, h, vi, measure }) {
  const ph = (p.photos || [])[0], score = p.detail?.content?.rating?.score, miss = h.missOf(p), last = h.last()[p.id];
  return (
    <tr ref={measure} data-index={vi} className="rw" data-pid={p.id} tabIndex={0} aria-label={`${h.nm(p)} 고치기`}>
      <td>{ph ? <img className="dt-th" src={ph.url} alt="" loading="lazy" /> : <span className="dt-th no">없음</span>}{(p.photos || []).length > 1 && <small className="mut"> +{p.photos.length - 1}</small>}</td>
      <td><b>{h.nm(p)}</b>{p.name?.ja && <><br /><small className="mut">{p.name.ja}</small></>}<br /><small className="mut dt-id">{p.id}</small></td>
      <td>{h.city[p.region] || p.region}</td><td>{h.kind[p.kind] || p.kind}</td>
      <td className="n">{score != null ? `★ ${Number(score).toFixed(1)}` : <Dash />}</td>
      <td>{p.editor_pick ? <span className="chip approved">에디터 픽</span> : <Dash />}</td>
      <td>{miss.length ? <span className="dt-miss" title={miss.join(', ')}>{miss.slice(0, 2).join(' · ')}{miss.length > 2 && ` 외 ${miss.length - 2}`}</span> : <span className="chip approved">다 있음</span>}</td>
      <td dangerouslySetInnerHTML={{ __html: h.nv(p) }} />
      <td>{last ? <>{h.date(last.at)}<br /><small className="mut">{String(last.actor).split('@')[0]}</small></> : <small className="mut">{p.updated_at ? h.date(p.updated_at) : '-'}</small>}</td>
    </tr>
  );
}

function List({ f, h }) {
  const q = useInfiniteQuery({
    queryKey: ['page', f.city, f.kind, f.miss, f.q],
    initialPageParam: null,
    queryFn: async ({ pageParam }) => { const j = await h.api('page', { region: f.city, kind: f.kind, miss: f.miss, q: f.q, after: pageParam, limit: SIZE }); h.keep(j.rows); return j; },
    getNextPageParam: (j) => j.next ?? undefined,
    placeholderData: keepPreviousData,
  });
  const rows = q.data?.pages.flatMap((x) => x.rows) ?? [];
  const box = useRef(null), [top, setTop] = useState(0);
  useEffect(() => { const t = box.current ? box.current.getBoundingClientRect().top + scrollY : 0; if (Math.abs(t - top) > 1) setTop(t); });
  const v = useWindowVirtualizer({ count: rows.length, estimateSize: () => 86, overscan: 8, scrollMargin: top, getItemKey: (i) => rows[i].id });
  const items = v.getVirtualItems(), end = items.at(-1)?.index ?? 0;
  useEffect(() => { if (q.hasNextPage && !q.isFetching && !q.isError && end >= rows.length - 12) q.fetchNextPage(); }, [end, rows.length, q.hasNextPage, q.isFetching, q.isError]);
  if (q.isPending) return <div style={{ padding: '14px 0' }}><p className="mut" role="status" style={{ margin: 0 }}>장소 50곳을 불러오는 중이에요…</p><div className="ldbar mv"><i /></div></div>;
  const again = <div className="empty" role="alert">{q.error?.message || '불러오지 못했어요'} <button className="btn g s" onClick={() => (rows.length ? q.fetchNextPage() : q.refetch())}>다시 불러오기</button></div>;
  if (q.isError && !rows.length) return again;
  if (!rows.length) return <div className="empty">조건에 맞는 장소가 없어요</div>;
  const before = items.length ? items[0].start - top : 0, after = items.length ? v.getTotalSize() - (items.at(-1).end - top) : 0;
  const pad = (px) => px > 0 && <tr aria-hidden="true"><td colSpan={9} style={{ height: px, padding: 0, border: 0 }} /></tr>;
  return (
    <>
      {q.isPlaceholderData && <div className="ldbar mv" role="progressbar" aria-label="찾는 중"><i /></div>}
      <div className="tw" ref={box} style={{ opacity: q.isPlaceholderData ? 0.5 : 1 }}>
        <table className="adt dtt"><thead><tr><th>사진</th><th>장소</th><th>도시</th><th>종류</th><th className="n">별점</th><th>에디터 픽</th><th>빠진 정보</th><th>네이버 확인</th><th>마지막 수정</th></tr></thead>
          <tbody>{pad(before)}{items.map((x) => <Row key={x.key} p={rows[x.index]} h={h} vi={x.index} measure={v.measureElement} />)}{pad(after)}</tbody></table>
      </div>
      {q.isError ? again : <p className="mut" role="status" style={{ textAlign: 'center', padding: '12px 0', margin: 0 }}>{q.hasNextPage ? `${n(rows.length)}곳까지 보여요 · 내리면 더 불러와요` : `${n(rows.length)}곳을 다 불러왔어요`}</p>}
    </>
  );
}

function App({ h, first }) {
  const [f, setF] = useState(first), [text, setText] = useState(first.q);
  const put = (x) => { const y = { ...f, ...x }; setF(y); h.filter(y); };
  useEffect(() => { const t = setTimeout(() => { const s = text.trim(); if (s !== f.q) put({ q: s }); }, 300); return () => clearTimeout(t); }, [text]);
  useEffect(() => { h.ready(); }, []);
  const c = useQuery({
    queryKey: ['count', f.city, f.kind, f.miss, f.q],
    queryFn: async () => { const j = await h.api('count', { region: f.city, kind: f.kind, miss: f.miss, q: f.q }); h.count(j, f.city); return j; },
    placeholderData: keepPreviousData,
  });
  const C = c.data, x = (k) => (C ? n(C[k]) : '-'), regs = h.regs(), rv = h.reviews();
  const Kpi = ({ v, l, d, ...o }) => <div className="kpi" {...o}><div className="n num">{v}</div><div className="l">{l}</div><div className="d">{d}</div></div>;
  const nv = () => { setText(''); put({ miss: 'nv', kind: '', q: '' }); };
  return (
    <>
      <div className="band">
        <Kpi v={x('total')} l="장소" d={f.city ? `${h.city[f.city] || f.city} · 모든 도시 ${n(regs.reduce((a, r) => a + r.count, 0))}곳` : `${regs.length}개 도시`} />
        <Kpi v={x('photos')} l="사진 있는 곳" d={`우리가 올린 사진 ${x('photo_n')}장`} />
        <Kpi v={x('missing')} l="정보가 빠진 곳" d="사진 · 이름 · 영업시간 · 설명 · 확인 필요" />
        <Kpi v={C ? n(C.moved + C.lost) : '-'} l="네이버 확인 필요" d={`확인한 ${x('verified')}곳 중 · 위치 어긋남 ${x('moved')} · 못 찾음 ${x('lost')}`} role="button" tabIndex={0} style={{ cursor: 'pointer' }} title="누르면 어긋난 곳만 보여줘요" onClick={nv} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); nv(); } }} />
        <Kpi v={n(rv.length)} l="후기" d={`숨김 ${rv.filter((r) => r.hidden).length}개`} />
      </div>
      <div className="pan">
        <div className="adbar">
          <div className="adseg" role="tablist" aria-label="자료 종류">{[['place', `장소 ${x('total')}`], ['review', `후기 ${rv.length}`], ['log', '수정 기록']].map(([k, l]) => <button key={k} role="tab" data-dv={k} className={k === 'place' ? 'on' : ''} aria-selected={k === 'place'}>{l}</button>)}</div>
          <span className="sp" /><span id="dtLive" className="mut" /><button className="btn p s" id="dtNew">+ 장소 추가</button><button className="btn g s" id="dtRe">새로 불러오기</button>
        </div>
        <div className="adbar">
          <select aria-label="도시" value={f.city} onChange={(e) => put({ city: e.target.value })}><option value="">모든 도시</option>{regs.map((r) => <option key={r.region} value={r.region}>{h.city[r.region] || r.region} {n(r.count)}</option>)}</select>
          <select aria-label="종류" value={f.kind} onChange={(e) => put({ kind: e.target.value })}><option value="">모든 종류</option>{[...new Set([...(C?.kinds ?? []), ...(f.kind ? [f.kind] : [])])].map((k) => <option key={k} value={k}>{h.kind[k] || k}</option>)}</select>
          <select aria-label="빠진 정보" value={f.miss} onChange={(e) => put({ miss: e.target.value })}><option value="">빠진 정보 거르기</option>{h.miss.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <input type="search" placeholder="이름 · ID · 주소로 찾기" aria-label="이름 · ID · 주소로 찾기" value={text} onChange={(e) => setText(e.target.value)} />
          <span className="sp" /><span className="mut" aria-live="polite">{c.isError ? '수를 세지 못했어요' : `${x('match')}곳`}</span>
        </div>
        <List f={f} h={h} />
        <p className="adnote">줄을 누르면 오른쪽에서 고칠 수 있어요. 일정 · 도장 · 후기에서 쓰는 장소는 지울 수 없어요.</p>
      </div>
    </>
  );
}

let root, bump;
function Shell(p) { const [, set] = useState(0); bump = () => set((x) => x + 1); return <QueryClientProvider client={qc}><App {...p} /></QueryClientProvider>; }
export function mount(el, h, first) { root?.unmount(); root = createRoot(el); root.render(<Shell h={h} first={first} />); }
export function unmount() { root?.unmount(); root = bump = null; }
/* 바뀐 게 있을 때: 지금 보이는 것만 다시 받아요. 여러 쪽을 봤으면 첫 쪽들만 새로 받게 줄여요 */
export function refresh() { bump?.(); return qc.invalidateQueries(); }
export function clear() { unmount(); qc.clear(); }
