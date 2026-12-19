// Claude API 공통. 키는 Supabase secrets 의 ANTHROPIC_API_KEY (앱에는 절대 넣지 않아요)
import Anthropic from 'npm:@anthropic-ai/sdk@1';

export const claude = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') });
// 기본 모델. 비용을 줄이려면 secrets 에 CLAUDE_MODEL=claude-sonnet-5-5 (또는 claude-haiku-5-5)
export const MODEL = Deno.env.get('CLAUDE_MODEL') ?? 'claude-opus-5-5';
// 안전 필터가 거절하면 서버가 다른 모델로 한 번 더 돌려요
export const FALLBACK: { betas: Anthropic.Beta.AnthropicBeta[]; fallbacks: 'default' } = {
  betas: ['server-side-fallback-2026-07-01'],
  fallbacks: 'default',
};
