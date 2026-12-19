/**
 * Supabase 클라이언트 (프로젝트 sid-collect, 서울 리전 · 민 2026-12-16 선택).
 *
 * 아래 주소와 publishable 키는 원래 앱 안에 들어가는 공개 값이에요 (데이터는 RLS 가 지켜요).
 * 다른 프로젝트를 쓰려면 .env 에 EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY 를 넣으면 그게 우선이고,
 * EXPO_PUBLIC_SUPABASE_URL=off 면 서버 없이 샘플 데이터로만 돌아가요.
 * 비밀 키(service_role, 각 로그인 회사의 secret)는 절대 여기에 넣지 마세요: Supabase 대시보드에만.
 */
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const DEFAULT_URL = 'https://pmxvusgfgrkopwblrrpo.supabase.co';
const DEFAULT_KEY = 'sb_publishable_yHiAgH0Dz11VHCUMk5klxw_mOwjpt7X';

const envUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
export const supabaseUrl = envUrl === 'off' ? undefined : envUrl || DEFAULT_URL;
const url = supabaseUrl;
export const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || DEFAULT_KEY;
const anonKey = supabaseKey;

export const supabase: SupabaseClient | null =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: {
          storage: Platform.OS === 'web' ? undefined : AsyncStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: Platform.OS === 'web',
          flowType: 'pkce',
        },
      })
    : null;

export const isSupabaseConfigured = supabase !== null;
