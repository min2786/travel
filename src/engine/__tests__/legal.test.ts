/// <reference types="node" />
/** 웹 체험판의 약관·방침이 홈페이지와 같은 글인지. 홈페이지에는 사업장 주소 한 줄만 더 있고, 약관 마지막 연락처 줄은 홈페이지 말로 적어요 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { EFFECTIVE, PRIVACY, TERMS, type LegalBlock } from '../../data/legal';

type Home = { EFFECTIVE: Record<string, string>; PRIVACY: Record<string, LegalBlock[]>; TERMS: Record<string, LegalBlock[]> };
const w: { LEGAL?: Home } = {};
new Function('window', readFileSync(join(__dirname, '../../../homepage/public/legal-data.js'), 'utf8'))(w);
const home = w.LEGAL!;
const isAddress = (b: LegalBlock) => 'li' in b && /^(住所|주소|Address)/.test(b.li);

for (const l of ['ja', 'ko', 'en'] as const)
  test(`legal: ${l} 약관·방침과 시행일이 홈페이지와 같아요`, () => {
    assert.equal(EFFECTIVE![l], home.EFFECTIVE[l]);
    assert.equal(home.PRIVACY[l].filter(isAddress).length, 1);
    assert.deepEqual(PRIVACY[l], home.PRIVACY[l].filter((b) => !isAddress(b)));
    assert.deepEqual(TERMS[l].slice(0, -1), home.TERMS[l].slice(0, -1));
  });

test('legal: 중국어도 일본어와 줄 수와 모양이 같아요', () => {
  const shape = (d: LegalBlock[]) => d.map((b) => ('table' in b ? b.table.map((r) => r.length) : [...Object.keys(b)].sort().join()));
  for (const doc of [PRIVACY, TERMS]) for (const l of ['zh-Hans', 'zh-Hant'] as const) assert.deepEqual(shape(doc[l]), shape(doc.ja));
});
