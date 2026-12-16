/**
 * 호텔 예약 읽기: 예약 메일 글 또는 스크린샷(이미지)을 받아 숙소 정보로 바꿔요.
 * 입력 { text?: string, image?: { data: base64, media_type: 'image/png' | 'image/jpeg' | 'image/webp' } }
 * 출력 { hotel: {name, address, check_in, check_out, booking_site, confirmation, guests} | null }
 */
import { z } from 'npm:zod@^4';
import { betaZodOutputFormat } from 'npm:@anthropic-ai/sdk@1/helpers/beta/zod';
import { claude, FALLBACK, MODEL } from '../_shared/claude.ts';
import { handle, json } from '../_shared/http.ts';
import { usage } from '../_shared/usage.ts';

const Hotel = z.object({
  found: z.boolean(),
  name: z.string(),
  name_ko: z.string(),
  address: z.string(),
  check_in: z.string().describe('YYYY-MM-DDTHH:MM local Korea time, empty if unknown'),
  check_out: z.string().describe('YYYY-MM-DDTHH:MM local Korea time, empty if unknown'),
  booking_site: z.string().describe('e.g. 楽天トラベル, じゃらん, Booking.com, Agoda, empty if unknown'),
  confirmation: z.string(),
  guests: z.number().int(),
});

handle(async (req) => {
  const { text, image } = await req.json();
  if (!text && !image?.data) return json({ error: 'text or image required' }, 400);
  const content: any[] = [];
  if (image?.data)
    content.push({
      type: 'image',
      source: { type: 'base64', media_type: image.media_type ?? 'image/jpeg', data: image.data },
    });
  content.push({
    type: 'text',
    text:
      (text ? `Booking email:\n"""\n${String(text).slice(0, 30000)}\n"""\n\n` : '') +
      'Extract the hotel booking in Korea from this. Leave a field empty (or 0) when it is not shown. Set found=false if this is not a hotel booking.',
  });
  const res = await claude.beta.messages.parse({
    model: MODEL,
    max_tokens: 2000,
    output_config: { effort: 'low', format: betaZodOutputFormat(Hotel) },
    messages: [{ role: 'user', content }],
    ...FALLBACK,
  }).catch((e) => {
    usage('claude_parse_hotel', false);
    throw e;
  });
  usage('claude_parse_hotel', true, res.usage?.input_tokens ?? 0, res.usage?.output_tokens ?? 0);
  const h = res.parsed_output;
  return json({ hotel: res.stop_reason !== 'refusal' && h?.found ? h : null });
});
