/**
 * 프로필 이모지 캐릭터 (민 2026-12-17 "이모지캐릭터로 하자"). 휴대폰 기본 이모지라 그림 파일이 없어요.
 * 프로필에는 이모지 글자 하나만 저장해요 (profiles.avatar_emoji). 바탕색은 앱에서 이모지마다 정해요.
 */
export interface AvatarChar {
  e: string;
  /** 동그라미 바탕 (연한 색, 누가 누군지 구분) */
  bg: string;
}

export const AVATAR_GROUPS: { id: 'animal' | 'face' | 'trip'; chars: AvatarChar[] }[] = [
  {
    id: 'animal',
    chars: [
      { e: '🐻', bg: '#f6e4d2' },
      { e: '🐰', bg: '#fde6ee' },
      { e: '🐱', bg: '#fff0cc' },
      { e: '🐶', bg: '#f3e8dc' },
      { e: '🦊', bg: '#ffe2cf' },
      { e: '🐼', bg: '#e8ecef' },
      { e: '🐨', bg: '#e4eaf2' },
      { e: '🐯', bg: '#ffe9c7' },
      { e: '🐹', bg: '#fbe9dc' },
      { e: '🐧', bg: '#dfeefa' },
      { e: '🐥', bg: '#fff5c2' },
      { e: '🐸', bg: '#e1f4d9' },
    ],
  },
  {
    id: 'face',
    chars: [
      { e: '😎', bg: '#e2ecfb' },
      { e: '🤩', bg: '#fff1c9' },
      { e: '😋', bg: '#ffe6dc' },
      { e: '🥰', bg: '#fde3ea' },
      { e: '🤠', bg: '#f4e7d6' },
      { e: '🥳', bg: '#ece4fb' },
    ],
  },
  {
    id: 'trip',
    chars: [
      { e: '🧳', bg: '#f2e6dd' },
      { e: '📸', bg: '#e6ebf1' },
      { e: '🍜', bg: '#ffeedd' },
      { e: '🍡', bg: '#fbe4ec' },
      { e: '🌸', bg: '#fde7ef' },
      { e: '🗺️', bg: '#e0f0ea' },
    ],
  },
];

export const AVATARS: AvatarChar[] = AVATAR_GROUPS.flatMap((g) => g.chars);

/** 목록에 있는 캐릭터만 받아요 (서버 값이 이상하면 null) */
export function avatarOf(e: string | null | undefined): AvatarChar | null {
  if (!e) return null;
  return AVATARS.find((a) => a.e === e) ?? null;
}
