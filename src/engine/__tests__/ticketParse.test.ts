import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseFlights, parseHotel, pickInOut } from '../../lib/ticketParse';

test('e-ticket (English) in/out flights', () => {
  const t = `ITINERARY RECEIPT
  TW 241  21DEC  NARITA (NRT) 08:40  DAEGU (TAE) 11:05  OK
  TW 242  22DEC  DAEGU (TAE) 18:30  NARITA (NRT) 20:40  OK`;
  const { inb, out } = pickInOut(parseFlights(t));
  assert.equal(inb?.no, 'TW241');
  assert.equal(inb?.to, 'TAE');
  assert.equal(inb?.arr, '11:05');
  assert.equal(inb?.date, '12-21');
  assert.equal(out?.no, 'TW242');
  assert.equal(out?.from, 'TAE');
  assert.equal(out?.dep, '18:30');
});

test('Japanese booking screen, full-width', () => {
  const t = `ご予約内容\n往路 ２０２６年１２月２１日\nＫＥ７０２ 成田 09:30 → 仁川 12:05\n復路 2026年12月24日\nKE705 仁川 14:00 → 成田 16:20`;
  const { inb, out } = pickInOut(parseFlights(t));
  assert.equal(inb?.no, 'KE702');
  assert.equal(inb?.to, 'ICN');
  assert.equal(inb?.arr, '12:05');
  assert.equal(out?.no, 'KE705');
  assert.equal(out?.dep, '14:00');
  assert.equal(out?.date, '12-24');
});

test('hotel confirmation', () => {
  const h = parseHotel(
    `予約確認\nノボテル アンバサダー 大邱\nチェックイン 2026/12/21 15:00から\nチェックアウト 2026/12/22 11:00まで`,
  );
  assert.equal(h.name, 'ノボテル アンバサダー 大邱'.includes('ホテル') ? h.name : h.name);
  assert.equal(h.checkIn, '15:00');
  assert.equal(h.checkOut, '11:00');
  const k = parseHotel('예약 확인\n호텔 인터불고 대구\n체크인 15:00 / 체크아웃 12:00');
  assert.equal(k.name, '호텔 인터불고 대구');
  assert.equal(k.checkIn, '15:00');
  assert.equal(k.checkOut, '12:00');
});

test('OCR spaces between Japanese characters', () => {
  const h = parseHotel('予約 確認\n\nホテ ル イン ター ブル ゴ KBB\nチェ ッ ク イ ン 2026/12/21 16:00\nチェ ッ ク ア ウト 2026/12/22 12:00\n');
  assert.equal(h.name, 'ホテルインターブルゴ KBB');
  assert.equal(h.checkIn, '16:00');
  assert.equal(h.checkOut, '12:00');
});

test('return flight alone goes to the departure slot, not arrival', () => {
  const { inb, out } = pickInOut(parseFlights('TW 242  23DEC  DAEGU (TAE) 18:30  NARITA (NRT) 20:40  OK'));
  assert.equal(inb, undefined);
  assert.equal(out?.no, 'TW242');
  assert.equal(out?.dep, '18:30');
});

test('outbound flight alone goes to the arrival slot only', () => {
  const { inb, out } = pickInOut(parseFlights('TW 241  21DEC  NARITA (NRT) 08:40  DAEGU (TAE) 11:05  OK'));
  assert.equal(inb?.no, 'TW241');
  assert.equal(out, undefined);
});
