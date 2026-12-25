/**
 * 서버 한 대가 계산을 너무 많이 맡지 않게 차례를 세워요.
 * Supabase 는 한 대가 계산을 2초 넘게 쓰면 그 안의 요청을 모두 끊어요 (546). 쉬던 함수에 요청이 한꺼번에 오면 새로 켜진 한 대가
 * 장소를 읽는 동안 4~5개를 떠안아서 넘쳤어요. 그래서 하나씩 계산하고, 이미 많이 쓴 뒤의 요청은 다른 대로 넘겨요 (pass).
 */
export interface Turns {
  /** cost: 이 일에 들 것 같은 밀리초. 처음 온 일은 늘 여기서 해요. pass 가 없으면(이미 여러 번 넘어온 요청) 여기서 해요 */
  run<T>(cost: number, work: () => T, pass?: () => Promise<T>): Promise<T>;
  /** 지금까지 계산에 쓴 밀리초 */
  used(): number;
}

export function makeTurns(budget: number, now: () => number = () => performance.now()): Turns {
  let used = 0;
  let line: Promise<unknown> = Promise.resolve();
  return {
    used: () => used,
    async run<T>(cost: number, work: () => T, pass?: () => Promise<T>): Promise<T> {
      const here = () => {
        const t = now();
        try {
          return work();
        } finally {
          used += now() - t;
        }
      };
      const mine = line.then(async () => {
        // 앞사람의 답이 먼저 나갈 틈을 줘요 (혹시 끊겨도 다 된 답은 살아요)
        await new Promise((ok) => setTimeout(ok, 0));
        return pass && used && used + cost > budget ? { over: true as const } : { value: here() };
      });
      line = mine.catch(() => {});
      const r = await mine;
      if (!('over' in r)) return r.value;
      // 넘기는 동안 뒷사람은 기다리지 않아요. 넘기지 못하면 여기서 해요
      try {
        return await pass!();
      } catch (e) {
        console.error('다른 서버로 넘기지 못해 여기서 해요', e);
        return here();
      }
    },
  };
}
