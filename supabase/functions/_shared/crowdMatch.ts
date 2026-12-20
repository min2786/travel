/** 관광지 집중률 이름 맞추기 + 단계 (서버 함수 crowd 와 테스트가 같이 써요. 의존성 없는 순수 코드) */

/** 공백·괄호 안 글자·기호를 빼고 소문자로 */
export const normName = (s: string) =>
  s
    .replace(/\([^)]*\)|\[[^\]]*\]/g, '')
    .replace(/[\s·.,'’"\-_/]/g, '')
    .toLowerCase();

/** 이름 하나가 가질 수 있는 모양들: 괄호를 뺀 이름 + 괄호 안 이름 (예: N서울타워(남산서울타워)) */
const forms = (s: string) => [normName(s), ...[...s.matchAll(/\(([^)]*)\)/g)].map((m) => normName(m[1]))].filter(Boolean);

/** 요청 이름 하나에 맞는 관광지 이름 찾기. 이름이 똑같으면 그것, 아니면 한쪽이 다른 쪽을 품고 3글자 이상일 때만 (오매칭 방지: 가장 길게 겹치는 것) */
export function matchName(want: string, pool: string[]): string | undefined {
  const ws = forms(want);
  let best: string | undefined;
  let bestLen = 0;
  for (const p of pool) {
    for (const n of forms(p)) {
      for (const w of ws) {
        if (n === w) return p;
        const [a, b] = n.length < w.length ? [n, w] : [w, n];
        if (a.length >= 3 && b.includes(a) && a.length > bestLen) {
          best = p;
          bestLen = a.length;
        }
      }
    }
  }
  return best;
}
