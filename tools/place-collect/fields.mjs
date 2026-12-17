/** 채우기 파일의 칸 이름 → 서버 자료에서의 위치. match · check-fill · build 가 같이 써요. */
export const LOC_FIELDS = {
  name: ['name'], // places.name
  desc: ['detail', 'info', 'desc'],
  hours: ['detail', 'info', 'hours'],
  price: ['detail', 'info', 'price'],
  where: ['detail', 'info', 'where'],
  note: ['detail', 'content', 'note'],
  stamp: ['detail', 'content', 'stamp'],
};
/** 칸별 글자 수 상한 (일본어 기준으로 넉넉하게) */
export const MAX_LEN = { name: 80, desc: 140, hours: 120, price: 160, where: 60, note: 60, stamp: 20 };
export const LANGS = ['ja', 'ko', 'en'];

export function getPath(row, path) {
  return path.reduce((o, k) => (o == null ? undefined : o[k]), row);
}
export function setPath(row, path, v) {
  let o = row;
  for (const k of path.slice(0, -1)) o = o[k] ??= {};
  o[path.at(-1)] = v;
}
