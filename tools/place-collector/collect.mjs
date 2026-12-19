// 장소별 "한국인 후기 키워드" 수집기 (시험용).
// - 로그인 없이 공개 검색 화면만, 사람 속도로 천천히.
// - 캡차/차단이 보이면 우회하지 않고 즉시 멈춤.
// - 글·사진 원문은 저장하지 않음: 메모리에서 단어 빈도만 세고 버림. 저장물 = 단어 빈도 + 출처 링크.
// - 끄기: 실행 중 Ctrl+C, 또는 STOP 파일을 이 폴더에 만들기.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const MAX_PLACES = 10;           // 한 번에 최대 장소 수
const MAX_RESULTS = 8;           // 장소당 읽는 검색 결과 수
const DELAY_MS = [6000, 12000];  // 장소 사이 대기(랜덤)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = ([a, b]) => a + Math.random() * (b - a);

const STOP = new Set(('그리고 하지만 그래서 있는 있다 없는 없다 이다 입니다 합니다 했다 했습니다 같은 정말 너무 진짜 아주 가장 그냥 이번 오늘 우리 저희 여기 저기 이곳 에서 에게 으로 까지 부터 라고 하는 되는 위해 통해 대한 에는 에도 에서는 후기 리뷰 블로그 맛집 추천 방문 다녀왔 다녀온 내돈내산 네이버 카페 포스팅 가게 근처 열림 멤버십 내정보 프로필 보기 임직원혜택 사진 주소 서울 부산 마포구 해운대구 마포 해운대 영업시간 출구에서 도보 시간 위치 정보 이용 로그인 메뉴 전체 검색').split(/\s+/));

const places = JSON.parse(fs.readFileSync(new URL('./places.json', import.meta.url), 'utf8')).slice(0, MAX_PLACES);
fs.mkdirSync(new URL('./out/', import.meta.url), { recursive: true });
const outFile = new URL(`./out/notes-${new Date().toISOString().slice(0, 10)}.json`, import.meta.url);

let browser;
try { browser = await chromium.launch({ channel: 'msedge', headless: false }); }
catch { browser = await chromium.launch({ channel: 'chrome', headless: false }); }
const page = await browser.newPage({ locale: 'ko-KR' });

const results = [];
let blocked = null;
for (const p of places) {
  if (fs.existsSync(new URL('./STOP', import.meta.url))) { console.log('STOP 파일 발견 → 중단'); break; }
  const q = `${p.area} ${p.name} 후기`;
  const url = `https://search.naver.com/search.naver?ssc=tab.blog.all&query=${encodeURIComponent(q)}`;
  console.log(`[${results.length + 1}/${places.length}] ${p.name}`);
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await sleep(1500 + Math.random() * 1500);
    // 차단 판정은 "화면에 보이는 글자"와 주소로만 한다 (페이지 소스 속 스크립트 단어는 무시)
    const visible = (await page.evaluate(() => document.body?.innerText || '')).slice(0, 5000);
    const title = await page.title();
    if (/자동입력 방지|비정상적인 접근|접근이 제한|보안문자|captcha/i.test(visible) || /captcha|nid\.naver\.com\/(login|nidlogin)/i.test(page.url())) {
      blocked = `${p.name}에서 차단/캡차 감지 (제목: ${title}, 주소: ${page.url().slice(0, 80)})`;
      try { await page.screenshot({ path: new URL('./out/blocked.png', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1') }); } catch {}
      console.log('⚠ ' + blocked + '\n   화면을 out/blocked.png 로 저장했습니다. 멈춥니다.'); break;
    }
    await page.mouse.wheel(0, 800); await sleep(800 + Math.random() * 800);
    // 결과 링크(블로그/카페 글)와 보이는 텍스트
    const items = await page.evaluate((max) => {
      const out = [];
      const seen = new Set();
      for (const a of document.querySelectorAll('a[href*="blog.naver.com"], a[href*="cafe.naver.com"], a[href*="tistory.com"]')) {
        const href = a.href.split('?')[0];
        if (seen.has(href) || /MyBlog\.naver|section\.cafe\.naver\.com\/?$/.test(href)) continue;
        const box = a.closest('li, div.total_wrap, div.view_wrap, div.detail_box') || a.parentElement;
        const text = (box?.innerText || a.innerText || '').slice(0, 600);
        if (text.length < 30) continue;
        seen.add(href); out.push({ href, text });
        if (out.length >= max) break;
      }
      return out;
    }, MAX_RESULTS);
    // 원문은 여기서만 사용하고 버린다: 단어 빈도만 남김
    const freq = new Map();
    for (const it of items) {
      for (const w of it.text.match(/[가-힣]{2,}/g) || []) {
        if (STOP.has(w) || w.includes(p.name.replace(/\s/g, ''))) continue;
        freq.set(w, (freq.get(w) || 0) + 1);
      }
    }
    const top = [...freq.entries()].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, 15);
    results.push({ id: p.id, name: p.name, query: q, readCount: items.length, keywords: top.map(([w, c]) => ({ w, c })), links: items.map((i) => i.href) });
    console.log(`   글 ${items.length}건 읽음, 키워드: ${top.slice(0, 6).map(([w]) => w).join(', ')}`);
  } catch (e) {
    results.push({ id: p.id, name: p.name, query: q, error: String(e).slice(0, 150) });
    console.log('   오류: ' + String(e).slice(0, 100));
  }
  await sleep(rnd(DELAY_MS));
}
await browser.close();
fs.writeFileSync(outFile, JSON.stringify({ at: new Date().toISOString(), blocked, results }, null, 2));
console.log(`\n저장: ${outFile.pathname}\n성공 ${results.filter((r) => r.readCount > 0).length}/${places.length}${blocked ? ' (중간에 차단 감지로 멈춤)' : ''}`);
