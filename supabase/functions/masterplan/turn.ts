/**
 * 서버 한 대가 계산을 너무 많이 맡지 않게 차례를 세워요.
 * Supabase 는 한 대가 계산을 1초 넘게 쓰면 새 요청을 다른 대에 주고, 2초 넘게 쓰면 그 안의 요청을 모두 끊어요 (546).
 * 그래서 1초를 쓰기 전에는 넘겨도 같은 대로 되돌아와요 (2026-12-25: 짧은 여행 몇 개 뒤에 온 14일 여행 3개가 세 번씩 되돌아와
 * 넘길 횟수를 다 쓰고, 한 대가 모두 떠안다가 끊겼어요). 쉬는 선(rest)을 넘은 뒤에만 넘기고, 끊길 만큼은 어떤 때도 맡지 않아요.
 */
export interface Limits {
  /** 켜지느라 이미 쓴 것 (장소를 읽는 몫은 add 로 더해요) */
  base: number;
  /** 요청 하나를 받고 답을 내보내는 데 드는 것 */
  each: number;
  /** 이만큼 쓰면 서버가 새 요청을 안 받아요. 그 전에는 넘기지 않아요 */
  rest: number;
  /** 넘길 곳이 있으면 여기까지만 맡아요 */
  soft: number;
  /** 넘길 곳이 없어도 이보다 더는 맡지 않아요 */
  hard: number;
}

export interface Job<T> {
  /** 이 일에 들 것 같은 밀리초 */
  cost: number;
  work: () => T;
  /** 다른 대로 넘기기. 없으면 더 넘길 수 없는 요청이에요 */
  pass?: () => Promise<T>;
  /** 이 대가 넘겼다가 되돌아온 요청이에요 (또 넘겨도 되돌아와요) */
  back?: boolean;
}

/** 맡을 수도 넘길 수도 없을 때. 잠깐 뒤에 다시 보내면 돼요 */
export class Busy extends Error {}

export interface Turns {
  run<T>(job: Job<T>): Promise<T>;
  /** 일정 짜기 말고 따로 쓴 밀리초를 더해요 (장소 읽기) */
  add(ms: number): void;
  /** 지금까지 쓴 것 같은 밀리초 */
  spent(): number;
}

export function makeTurns(limits: Limits, now: () => number = () => performance.now()): Turns {
  let spent = limits.base;
  let done = 0;
  let line: Promise<unknown> = Promise.resolve();
  return {
    add: (ms) => void (spent += ms),
    spent: () => spent,
    async run<T>({ cost, work, pass, back }: Job<T>): Promise<T> {
      spent += limits.each;
      const here = () => {
        const t = now();
        try {
          return work();
        } finally {
          spent += now() - t;
          done++;
        }
      };
      const mine = line.then(async () => {
        // 앞사람의 답이 먼저 나갈 틈을 줘요 (혹시 끊겨도 다 된 답은 살아요)
        await new Promise((ok) => setTimeout(ok, 0));
        // 갓 켜진 대의 첫 일은 늘 여기서 해요
        if (!done) return { value: here() };
        if (pass && !back && spent >= limits.rest && spent + cost > limits.soft) return { over: true as const };
        if (spent + cost <= limits.hard) return { value: here() };
        return { over: true as const };
      });
      line = mine.catch(() => {});
      const r = await mine;
      if (!('over' in r)) return r.value;
      if (!pass) throw new Busy('바빠서 맡지 못해요');
      // 넘기는 동안 뒷사람은 기다리지 않아요. 넘기지 못하면 아직 자리가 있을 때만 여기서 해요
      try {
        return await pass();
      } catch (e) {
        if (spent + cost > limits.hard) throw new Busy('넘기지도 맡지도 못해요', { cause: e });
        console.error('다른 서버로 넘기지 못해 여기서 해요', e);
        return here();
      }
    },
  };
}
