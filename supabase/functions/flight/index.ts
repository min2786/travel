/**
 * 항공편 조회: 편명 + 날짜 → 출발/도착 공항·시각 (입국·출국 카드 자동 채우기, 지연 알림)
 * 입력 { number: 'TW241', date: '2026-12-21' }
 * 출력 { flight: { number, airline, status, dep: {iata, name, scheduled, revised}, arr: {...} } | null }
 * 키: secrets 에 AERODATABOX_KEY (RapidAPI 의 AeroDataBox, 무료 요금제로 시작 가능)
 */
import { handle, json } from '../_shared/http.ts';

const KEY = Deno.env.get('AERODATABOX_KEY');
const side = (s: any) =>
  s && {
    iata: s.airport?.iata,
    name: s.airport?.name,
    scheduled: s.scheduledTime?.local,
    revised: s.revisedTime?.local ?? s.predictedTime?.local ?? null,
    terminal: s.terminal ?? null,
  };

handle(async (req) => {
  const { number, date } = await req.json();
  const n = String(number ?? '')
    .replace(/\s/g, '')
    .toUpperCase();
  if (!/^[A-Z0-9]{2}\d{1,4}$/.test(n) || !/^\d{4}-\d{2}-\d{2}$/.test(date ?? ''))
    return json({ error: 'number/date' }, 400);
  if (!KEY) return json({ error: 'no AERODATABOX_KEY' }, 501);
  const r = await fetch(`https://aerodatabox.p.rapidapi.com/flights/number/${n}/${date}?withAircraftImage=false`, {
    headers: { 'X-RapidAPI-Key': KEY, 'X-RapidAPI-Host': 'aerodatabox.p.rapidapi.com' },
  });
  if (r.status === 204 || r.status === 404) return json({ flight: null });
  const list = await r.json();
  const f = Array.isArray(list) ? list[0] : null;
  if (!f) return json({ flight: null });
  return json({
    flight: {
      number: f.number,
      airline: f.airline?.name,
      status: f.status,
      dep: side(f.departure),
      arr: side(f.arrival),
    },
  });
});
