/**
 * 마스터플랜 서버 설정 읽기 (관리자 사이트 앱 관리 > 마스터플랜에서 "공개"한 것).
 * 서버 함수 engine_config_live() 를 읽고, 기기에 저장해 두었다가 서버가 안 되면 그걸 써요.
 * 서버에 설정이 없거나 읽지 못하면 null → 앱은 원래 화면 그대로예요.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { supabase } from './supabase';
import type { ChoiceDesign, ChoiceGroup } from '../masterplan/config';

export interface ServerChoices {
  groups: ChoiceGroup[];
  designs: Record<string, ChoiceDesign>;
}

const KEY = 'engineChoices';
let cur: ServerChoices | null = null;
let started = false;
const subs = new Set<(c: ServerChoices | null) => void>();

/** 서버 설정 덩어리에서 앱이 쓰는 부분(선택지 묶음·디자인)만 꺼내요. 모양이 이상하면 null */
export function pickChoices(cfg: unknown): ServerChoices | null {
  const c = cfg as { groups?: unknown; designs?: unknown } | null;
  if (!c || !Array.isArray(c.groups) || !c.groups.length) return null;
  const groups = (c.groups as ChoiceGroup[]).filter(
    (g) => g && typeof g.id === 'string' && Array.isArray(g.choices) && g.title && typeof g.title === 'object',
  );
  if (!groups.length) return null;
  const designs = c.designs && typeof c.designs === 'object' ? (c.designs as Record<string, ChoiceDesign>) : {};
  return { groups, designs };
}

function set(c: ServerChoices | null) {
  cur = c;
  subs.forEach((f) => f(c));
}

async function start() {
  if (started) return;
  started = true;
  try {
    const v = await AsyncStorage.getItem(KEY);
    if (v) set(pickChoices(JSON.parse(v)));
  } catch {
    /* 깨진 저장본은 무시 */
  }
  if (!supabase) return;
  try {
    const { data, error } = await supabase.rpc('engine_config_live');
    if (error) return;
    const c = pickChoices(data);
    set(c);
    if (c) AsyncStorage.setItem(KEY, JSON.stringify(data)).catch(() => {});
    else AsyncStorage.removeItem(KEY).catch(() => {});
  } catch {
    /* 서버가 안 되면 저장해 둔 걸 그대로 써요 */
  }
}

export function useServerChoices(): ServerChoices | null {
  const [c, setC] = useState(cur);
  useEffect(() => {
    subs.add(setC);
    start();
    return () => {
      subs.delete(setC);
    };
  }, []);
  return c;
}
