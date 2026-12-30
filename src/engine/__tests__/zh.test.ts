/// <reference types="node" />
/**
 * 중국어 간체·번체 사전 검사 (민 2026-12-17): 자리표시 개수, 화면 글 빠짐, 약관 전부 번역.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import ts from 'typescript';

import { PRIVACY, TERMS, legalFor } from '../../data/legal';
import { pickText, txFor, zhLookup } from '../../i18n/lookup';
import { ZH } from '../../i18n/zh';

const SRC = join(__dirname, '../..');
const JA = /[\u3040-\u30ff\u3400-\u9fff]/;
const HANGUL = /[\uac00-\ud7af]/;

/** 코드 안 일본어 글자 (tx · L · ja: …) 모으기 — {} 는 실행 중 값 */
function jaLiterals(): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) {
        if (f !== '__tests__') walk(p);
      } else if (/\.tsx?$/.test(f) && !/i18n\/(en|zh)\.ts$/.test(p)) {
        const sf = ts.createSourceFile(p, readFileSync(p, 'utf8'), ts.ScriptTarget.Latest, true);
        const add = (s: string) => {
          if (JA.test(s) && !HANGUL.test(s) && !out.has(s)) out.set(s, p.slice(SRC.length + 1));
        };
        const v = (n: ts.Node): void => {
          if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) add(n.text);
          else if (ts.isTemplateExpression(n)) add(n.head.text + n.templateSpans.map((s) => '{}' + s.literal.text).join(''));
          else if (ts.isJsxText(n) && n.text.trim()) add(n.text.trim());
          ts.forEachChild(n, v);
        };
        v(sf);
      }
    }
  };
  walk(SRC);
  return out;
}

/** 이미 중국어로 쓴 글자 (중국어 화면 전용 분기) */
const ZH_ONLY = new Set([
  '日元', '日圓', '美元', '人民幣', '港元', '港幣', '新台币', '欧元', '歐元', '（约{}{}）',
  '简体中文', '繁體中文', '已切换为简体中文', '已切換為繁體中文',
  '2026年12月30日', // 약관 시행일 (일본어와 같은 글)
  '韩元', '韓元', '15,000韩元', '15,000韓元', '{}年{}月{}日 {}', '小时', '小時', '分钟', '分鐘',
]);

test('zh: every Japanese text in the app has Simplified and Traditional Chinese', () => {
  const missing = [...jaLiterals()]
    .filter(([ja]) => !(ja in ZH) && !ZH_ONLY.has(ja))
    .map(([ja, f]) => `${f}: ${ja}`);
  assert.deepEqual(missing, []);
});

test('zh: placeholders match the Japanese key', () => {
  const bad: string[] = [];
  for (const [ja, pair] of Object.entries(ZH)) {
    const n = (ja.match(/\{\}/g) ?? []).length;
    const named = (ja.match(/\{[a-zA-Z]\w*\}/g) ?? []).sort().join();
    for (const zh of pair) {
      const idx = (zh.match(/\{\d\}/g) ?? []).map((x) => Number(x[1]));
      const okIdx = idx.length === n && new Set(idx).size === n && idx.every((x) => x < n);
      const okNamed = (zh.match(/\{[a-zA-Z]\w*\}/g) ?? []).sort().join() === named;
      if (!okIdx || !okNamed || !zh.trim()) bad.push(`${ja} → ${zh}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('zh: lookup, patterns, fallback', () => {
  assert.equal(txFor('zh-Hans', '到着しました', '도착했어요'), ZH['到着しました'][0]);
  assert.equal(txFor('zh-Hant', '到着しました', '도착했어요'), ZH['到着しました'][1]);
  // {} 패턴: 숫자가 들어가요
  const p = Object.keys(ZH).find((k) => k === '{}分');
  if (p) assert.equal(zhLookup('15分', 0), ZH[p][0].replace('{0}', '15'));
  // 사전에 없으면 영어 → 없으면 일본어
  assert.equal(txFor('zh-Hans', 'まだ翻訳のない文', '번역 없음', 'No translation yet'), 'No translation yet');
  assert.equal(pickText({ ja: 'まだ翻訳のない文', ko: 'x', 'zh-Hant': '自訂' }, 'zh-Hant'), '自訂');
  // 일본어 그대로는 안 돼요 (가나가 섞이면 안 됨)
  for (const [ja, [hans, hant]] of Object.entries(ZH)) {
    if (/^[\u3040-\u30ff]+$/.test(ja)) continue; // 이름 한 글자 등
    assert.ok(!/[\u3040-\u309f]/.test(hans + hant), `kana left: ${ja}`);
  }
});

test('zh: terms and privacy are fully translated', () => {
  for (const doc of [PRIVACY, TERMS]) {
    for (const l of ['zh-Hans', 'zh-Hant'] as const) {
      const b = legalFor(doc, l);
      assert.notEqual(b, doc.en, `${l} fell back to English`);
      assert.equal(b.length, doc.ja.length);
    }
  }
});

test('zh: place data keeps Chinese fields', async () => {
  const { parsePlace } = await import('../../lib/cityCore');
  const p = parsePlace({
    id: 'bs-x',
    region: 'busan',
    kind: 'eat',
    name: { ja: 'ミルミョン', ko: '밀면', en: 'Milmyeon', 'zh-Hans': '小麦冷面', 'zh-Hant': '小麥冷麵' },
    lat: 35.1,
    lng: 129.0,
    hours: [],
    detail: { content: { note: { ja: '名物', ko: '명물' }, stamp: { ja: 'ツルッ', ko: '후루룩' } } },
  });
  assert.ok(p);
  assert.equal(pickText(p!.name, 'zh-Hant'), '小麥冷麵');
  assert.equal(pickText(p!.name, 'zh-Hans'), '小麦冷面');
});

test('긴 서버 설명글은 패턴에 걸려 일본어가 섞이지 않고 영어로 떨어져요', async () => {
  const { pickText } = await import('../../i18n/lookup');
  const ja = '東京のマンダリン オリエンタルで腕を振るった日本人寿司職人・佐藤杏輔氏が、自ら厳選した天然ネタで江戸前寿司のおまかせを提供するお店です。';
  assert.equal(pickText({ ja, ko: 'x', en: 'An omakase sushi' } as never, 'zh-Hans'), 'An omakase sushi');
});
