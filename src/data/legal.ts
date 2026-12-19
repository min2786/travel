/**
 * 이용약관 · 개인정보 처리방침 앱 안 화면 글 (민 2026-12-17 정함, Claude Doc 'ミチクサ韓国 이용약관·개인정보 처리방침 초안' rev 54에서 옮김).
 * 글을 고치면 문서와 여기를 같이 고쳐요. 시행일은 EFFECTIVE 에 넣으면 맨 위에 보여요 (비어 있으면 줄을 숨겨요).
 */
import { isZh, zhLookup, type Lang, type Localized } from '../i18n/lookup';

export type LegalBlock = { h: string } | { p: string } | { li: string; n?: number } | { table: string[][] };

/** 시행일 (게시하는 날). 정해지면 예: { ja: '2027年1月1日', ko: '2027년 1월 1일', en: 'January 1, 2027' } */
export const EFFECTIVE: Localized | null = null;

type Doc = Record<'ja' | 'ko' | 'en', LegalBlock[]>;

export const PRIVACY: Doc = {
  ja: [
    {
      p: 'イ・スンフン（以下「運営者」）は、旅行アプリ「ミチクサ韓国」（以下「本サービス」）を運営し、日本の個人情報の保護に関する法律、韓国の個人情報保護法その他の関係法令を守ります。',
    },
    { h: '1. 取得する情報と利用目的' },
    {
      table: [
        ['情報', '利用目的', '必須か'],
        [
          'メールアドレス、ログイン方法、ログイン先から受け取る名前・プロフィール画像、メールログインのパスワード（暗号化して保存）',
          '本人確認、ログイン、お知らせ',
          'ログイン時に必須',
        ],
        [
          'アプリの言語、旅の好み（同行者、好きなこと、旅のペース、苦手な食べ物、予算の目安）',
          '旅程・スポットのおすすめ',
          '任意',
        ],
        [
          '旅程、日付、地域、便名と時刻、宿泊先の名前・住所・チェックイン/アウト、メモ',
          '旅程の保存・計算、同行者との共有',
          '機能を使うとき',
        ],
        ['同行者のアカウントと役割、招待リンク', '一緒に旅程を作る', '機能を使うとき'],
        ['スタンプ（場所、時刻）', '旅の記録', '機能を使うとき'],
        ['口コミ（星、本文、お住まいの都市、写真）', '他の旅行者へのスポット情報', '機能を使うとき'],
        ['旅行精算（割り勘）：同行者の名前、支出・預り金・返金の記録、精算結果、「送りました／受け取りました」の表示', '支出の記録と精算金額の計算・共有（送金は行いません）', '機能を使うとき'],
        ['位置情報（付近または正確な位置）', '旅行中の同行者との位置共有、到着確認', 'オンにしたときだけ'],
        ['プッシュ通知トークン、OS、通知設定', '通知を送る', '通知を許可したとき'],
        ['お問い合わせの件名・本文、言語、OS、アプリのバージョン', 'お問い合わせへの回答', 'お問い合わせ時'],
        ['アプリのバージョン、OS、画面の利用時間（個人を特定しない乱数）', '不具合の確認、サービス改善', '自動'],
      ],
    },
    {
      p: '苦手な食べ物はおすすめにだけ使い、健康や信仰に関する情報としては扱いません。航空券・宿泊予約の写真から文字を読む機能は端末の中で処理し、写真をサーバーへ送りません。',
    },
    { h: '2. 保存期間と削除' },
    {
      li: '会員情報と旅の情報：退会まで。退会するとすぐに削除します。ただし他の人と共有している旅程に追加した内容は、作成者を表示せずに残ることがあります。旅行精算に入力された名前は「退会したユーザー」に置き換えて残します。',
    },
    {
      li: '位置情報：旅行最終日の23:59（韓国時間）に共有が自動でオフになり、いつでもオフにできます。',
    },
    { li: '招待リンク：作成から30日。' },
    { li: 'お問い合わせ：回答後3年' },
    { li: '利用記録（画面・エラー）：90日' },
    {
      li: '退会記録：退会日時とログイン方法だけを、個人を特定できない形で保存します。',
    },
    { li: '法令で保存が求められる情報は、その期間保存します。' },
    { h: '3. 第三者提供' },
    {
      p: '運営者は、本人の同意または法令に基づく場合を除き、個人情報を第三者に提供しません。同じ旅のメンバーには名前・プロフィール画像と共有した旅程が表示され、口コミは本サービスの利用者全員に表示されます。',
    },
    { h: '4. 委託と外国にある第三者への提供' },
    {
      table: [
        ['提供先', '国', '委託内容', '情報'],
        ['Supabase Inc.', '米国の会社、データは韓国（ソウル）のサーバー', 'サーバー、ログイン、保存', '1の表の情報'],
        ['650 Industries, Inc.（Expo）', '米国', 'プッシュ通知の送信', '通知トークン、通知内容'],
        ['Google、Apple、LINEヤフー株式会社、カカオ', '米国・日本・韓国', 'ソーシャルログイン', 'ログインの要求と結果'],
        [
          'カカオ、韓国公共データポータル、OpenStreetMap関連サービス、AeroDataBox',
          '韓国・ドイツなど',
          'スポット検索、公共交通・航空便の照会',
          '検索語、出発・到着の座標、便名',
        ],
      ],
    },
    {
      p: '運営者は韓国にあり、本サービスの情報は主に韓国で取り扱われます。韓国には個人情報保護法があり、個人情報保護委員会が監督しています。米国には連邦全体の包括的な個人情報保護法はなく、州法や分野ごとの法律があります。各国の制度は個人情報保護委員会（日本）が公表する資料でも確認できます。',
    },
    { h: '5. 利用者の権利' },
    {
      p: '利用者は、自分の情報の開示、訂正、削除、利用停止をいつでも求めることができます。アプリの設定から直接変更・退会できるほか、info@sid4d.comでも受け付けます。運営者は遅くとも10日以内に回答します。',
    },
    { h: '6. 端末に保存する情報' },
    {
      p: 'アプリはログイン状態と設定を端末の保存領域に置きます。広告のための追跡ツールは使いません。',
    },
    { h: '7. 安全管理措置' },
    {
      p: '通信は暗号化（HTTPS）し、データは行単位のアクセス制御で本人と同じ旅のメンバーだけが見られるようにしています。管理者のアクセスは最小限にします。',
    },
    { h: '8. 未成年の方' },
    {
      p: '本サービスは14歳以上を対象としています。18歳未満の方は保護者の同意を得てご利用ください。',
    },
    { h: '9. お問い合わせ窓口' },
    { li: '運営者：イ・スンフン' },
    { li: '個人情報の責任者：イ・スンフン' },
    { li: '連絡先：info@sid4d.com' },
    { h: '10. 改定' },
    {
      p: '本ポリシーを変更するときは、施行の7日前までにアプリ内でお知らせします。利用者に不利な変更は30日前までにお知らせします。',
    },
  ],
  ko: [
    {
      p: '이승훈(이하 "운영자")는 여행 앱 「ミチクサ韓国(미치쿠사 한국)」(이하 "서비스")를 운영하며, 「개인정보 보호법」 및 이용자가 사는 나라의 개인정보 관련 법령을 지킵니다.',
    },
    { h: '1. 모으는 정보와 목적' },
    {
      table: [
        ['정보', '목적', '필수 여부'],
        [
          '메일 주소, 로그인 방식, 로그인 회사가 주는 이름·프로필 사진, 메일 로그인 비밀번호(암호화)',
          '회원 확인, 로그인, 공지',
          '로그인 시 필수',
        ],
        ['앱 언어, 여행 취향(동행, 좋아하는 것, 일정 속도, 못 먹는 음식, 예산 정도)', '맞춤 일정·장소 추천', '선택'],
        [
          '여행 일정, 날짜, 지역, 항공편 번호와 시각, 숙소 이름·주소·체크인/아웃, 메모',
          '일정 저장·계산, 함께 가는 사람과 공유',
          '기능 사용 시',
        ],
        ['함께 가는 사람의 계정과 역할, 초대 링크', '함께 일정 짜기', '기능 사용 시'],
        ['도장 기록(장소, 시각)', '여행 기록', '기능 사용 시'],
        ['후기(별점, 글, 사는 도시, 사진)', '다른 여행자에게 장소 정보 제공', '기능 사용 시'],
        ['여행정산: 함께 가는 사람의 이름, 지출·회비·환불 기록, 정산 결과, "보냈어요/받았어요" 표시', '지출 기록과 정산 금액 계산·공유(송금은 하지 않음)', '기능 사용 시'],
        ['위치 정보(근처 또는 정확한 위치)', '여행 중 함께 가는 사람과 위치 공유, 도착 확인', '이용자가 켤 때만'],
        ['푸시 알림 토큰, OS, 알림 설정', '알림 보내기', '알림 허용 시'],
        ['문의 제목·내용, 언어, OS, 앱 버전', '문의 답변', '문의 시'],
        ['앱 버전, OS, 화면 사용 시간(개인을 알 수 없는 무작위 번호)', '오류 확인, 서비스 개선', '자동'],
      ],
    },
    {
      p: '못 먹는 음식은 음식 추천에만 쓰며, 건강이나 종교 정보로 다루지 않습니다. 항공권·숙소 사진에서 글자를 읽는 기능은 기기 안에서 처리하며, 사진을 서버로 보내지 않습니다.',
    },
    { h: '2. 보관 기간과 파기' },
    {
      li: '회원 정보와 여행 정보: 탈퇴할 때까지. 탈퇴하면 바로 지웁니다. 다만 다른 사람과 함께 쓰는 일정에 이용자가 추가한 내용은 작성자 표시 없이 남을 수 있습니다. 여행정산에 입력된 이름은 "탈퇴한 사용자"로 가려서 남습니다.',
    },
    {
      li: '위치 정보: 여행 마지막 날 23:59(한국 시간)에 공유가 자동으로 꺼지며, 이용자가 언제든 끌 수 있습니다.',
    },
    { li: '초대 링크: 만든 뒤 30일.' },
    { li: '문의 기록: 답변 후 3년' },
    { li: '이용 기록(화면·오류): 90일' },
    {
      li: '탈퇴 기록: 탈퇴 시각과 로그인 방식만, 개인을 알 수 없는 형태로 보관합니다.',
    },
    { li: '법령이 보관을 정한 정보는 그 기간 동안 따로 보관합니다.' },
    { p: '전자 파일은 되살릴 수 없는 방법으로 지웁니다.' },
    { h: '3. 제3자 제공' },
    {
      p: '운영자는 이용자 동의나 법령에 따른 경우가 아니면 개인정보를 다른 곳에 주지 않습니다. 같은 여행의 멤버에게는 이름·프로필 사진과 공유한 일정이 보이고, 후기는 서비스 이용자 모두에게 보입니다.',
    },
    { h: '4. 처리 위탁과 나라 밖 이전' },
    {
      table: [
        ['받는 곳', '나라', '맡기는 일', '넘어가는 정보'],
        ['Supabase Inc.', '미국 회사, 데이터는 한국(서울) 서버', '서버, 로그인, 저장', '1번 표의 정보'],
        ['650 Industries, Inc. (Expo)', '미국', '푸시 알림 전송', '알림 토큰, 알림 내용'],
        ['Google, Apple, LY Corporation(LINE), 카카오', '미국·일본·한국', '소셜 로그인', '로그인 요청과 결과'],
        [
          '카카오, 한국 공공데이터포털, OpenStreetMap 관련 서비스, AeroDataBox',
          '한국·독일 등',
          '장소 검색, 대중교통·항공편 조회',
          '검색어, 출발·도착 좌표, 항공편 번호',
        ],
      ],
    },
    {
      p: '나라 밖으로 가는 정보는 서비스를 쓰는 동안 네트워크로 전송되며, 위 회사의 보관 기간을 따릅니다. 이전을 원하지 않으면 해당 기능을 쓰지 않거나 탈퇴할 수 있습니다.',
    },
    { h: '5. 이용자의 권리' },
    {
      p: '이용자는 언제든 자기 정보를 보거나 고치거나 지우거나 처리를 멈춰 달라고 할 수 있습니다. 앱의 설정에서 직접 바꾸거나 탈퇴할 수 있고, info@sid4d.com로 요청할 수도 있습니다. 운영자는 10일 안에 답합니다.',
    },
    { h: '6. 자동으로 모으는 장치' },
    {
      p: '앱은 로그인 상태와 설정을 기기 저장공간에 둡니다. 광고 추적 도구는 쓰지 않습니다.',
    },
    { h: '7. 안전 조치' },
    {
      p: '전송은 암호화(HTTPS)하고, 데이터는 행 단위 접근 규칙으로 본인과 같은 여행 멤버만 볼 수 있게 합니다. 관리자 접근은 최소한으로 제한합니다.',
    },
    { h: '8. 아동' },
    { p: '서비스는 만 14세 이상을 대상으로 합니다.' },
    { h: '9. 개인정보 보호책임자' },
    { li: '이름: 이승훈' },
    { li: '연락처: info@sid4d.com' },
    {
      p: '개인정보 침해 신고·상담은 개인정보침해신고센터(국번 없이 118), 개인정보분쟁조정위원회(1833-6972)에 할 수 있습니다.',
    },
    { h: '10. 바뀔 때' },
    {
      p: '이 방침이 바뀌면 시행 7일 전에 앱 공지로 알립니다. 이용자에게 불리한 변경은 30일 전에 알립니다.',
    },
  ],
  en: [
    {
      p: 'Seunghoon Lee (“we”) runs the travel app “Michikusa Kankoku” (“the Service”) and follows Korea’s Personal Information Protection Act, Japan’s Act on the Protection of Personal Information and other laws that apply where you live.',
    },
    { h: '1. What we collect and why' },
    {
      table: [
        ['Information', 'Purpose', 'Required?'],
        [
          'Email address, sign-in method, name and profile photo from your sign-in provider, password for email sign-in (stored encrypted)',
          'Identify you, sign-in, notices',
          'Required to sign in',
        ],
        [
          'App language, travel preferences (who you travel with, interests, pace, foods you avoid, budget level)',
          'Personalized plans and suggestions',
          'Optional',
        ],
        [
          'Itinerary, dates, region, flight numbers and times, hotel name, address and check-in/out, notes',
          'Save and calculate plans, share with travel companions',
          'When you use these features',
        ],
        ['Companions’ accounts and roles, invite links', 'Plan together', 'When you use these features'],
        ['Stamps (place, time)', 'Trip record', 'When you use these features'],
        ['Reviews (stars, text, home city, photos)', 'Place information for other travelers', 'When you post one'],
        [
          'Trip Settle-up: names of companions, records of expenses, deposits and refunds, results, "sent / received" marks',
          'Record expenses and calculate and share who owes what (we do not move any money)',
          'When you use these features',
        ],
        [
          'Location (approximate or exact)',
          'Share location with companions during the trip, confirm arrival',
          'Only when you turn it on',
        ],
        ['Push token, OS, notification settings', 'Send notifications', 'When you allow notifications'],
        ['Support message subject and body, language, OS, app version', 'Answer your inquiry', 'When you contact us'],
        [
          'App version, OS, screen usage time (random number that does not identify you)',
          'Fix problems, improve the Service',
          'Automatic',
        ],
      ],
    },
    {
      p: 'Foods you avoid are used only for suggestions; we do not treat them as health or religious information. Reading text from ticket or hotel photos happens on your device, and the photos are not sent to our servers.',
    },
    { h: '2. How long we keep it' },
    {
      li: 'Account and trip data: until you delete your account, then deleted right away. Items you added to a trip shared with others may remain without your name. Names entered in Trip Settle-up are replaced with "Deleted user" and kept.',
    },
    {
      li: 'Location: sharing turns off automatically at 23:59 (Korea time) on the last day of the trip, and you can turn it off at any time.',
    },
    { li: 'Invite links: 30 days after creation.' },
    { li: 'Support messages: 3 years after the reply' },
    { li: 'Usage records (screens, errors): 90 days' },
    {
      li: 'Account deletion log: only the time and sign-in method, kept in a form that does not identify you.',
    },
    { li: 'Information the law requires us to keep is kept for that period.' },
    { h: '3. Sharing' },
    {
      p: 'We do not give your personal information to third parties unless you agree or the law requires it. Members of the same trip see your name, profile photo and the plans you share. Reviews are visible to all users of the Service.',
    },
    { h: '4. Service providers and transfers abroad' },
    {
      table: [
        ['Recipient', 'Country', 'Task', 'Information'],
        [
          'Supabase Inc.',
          'US company, data on servers in Seoul, Korea',
          'Servers, sign-in, storage',
          'Everything in the table in section 1',
        ],
        ['650 Industries, Inc. (Expo)', 'United States', 'Sending push notifications', 'Push token, notification text'],
        [
          'Google, Apple, LY Corporation (LINE), Kakao',
          'US, Japan, Korea',
          'Social sign-in',
          'Sign-in request and result',
        ],
        [
          'Kakao, Korea Public Data Portal, OpenStreetMap-based services, AeroDataBox',
          'Korea, Germany and others',
          'Place search, transit and flight lookups',
          'Search words, start and end coordinates, flight number',
        ],
      ],
    },
    {
      p: 'We are based in Korea, and the Service’s data is handled mainly in Korea.',
    },
    { h: '5. Your rights' },
    {
      p: 'You can ask at any time to see, correct or delete your information or to stop its use. You can change it or delete your account in the app’s settings, or write to info@sid4d.com. We answer within 10 days.',
    },
    { h: '6. Data stored on your device' },
    {
      p: 'The app keeps your sign-in state and settings on your device. We do not use advertising trackers.',
    },
    { h: '7. Security' },
    {
      p: 'Data is encrypted in transit (HTTPS), and row-level access rules let only you and members of the same trip see it. Administrator access is kept to a minimum.',
    },
    { h: '8. Children' },
    {
      p: 'The Service is for people aged 14 and over. Users under 18 need a parent’s or guardian’s consent.',
    },
    { h: '9. Contact' },
    { li: 'Operator: Seunghoon Lee' },
    { li: 'Privacy officer: Seunghoon Lee' },
    { li: 'Email: info@sid4d.com' },
    { h: '10. Changes' },
    {
      p: 'We announce changes in the app at least 7 days before they take effect, or 30 days before for changes that are less favorable to you.',
    },
  ],
};

export const TERMS: Doc = {
  ja: [
    { h: '第1条（目的）' },
    {
      p: '本規約は、イ・スンフン（以下「運営者」）が提供する旅行アプリ「ミチクサ韓国」（以下「本サービス」）の利用条件を定めるものです。',
    },
    { h: '第2条（規約への同意と変更）' },
    {
      li: '利用者は、本サービスの利用開始または会員登録をもって本規約に同意したものとみなします。',
      n: 1,
    },
    {
      li: '運営者は関係法令に反しない範囲で本規約を変更でき、施行の7日前まで（利用者に不利な変更は30日前まで）にアプリ内でお知らせします。',
      n: 2,
    },
    { li: '変更後の規約に同意しない場合は、退会することができます。', n: 3 },
    { h: '第3条（アカウント）' },
    {
      li: '利用者は、Google、Apple、LINE、カカオのアカウントまたはメールアドレスで登録できます。登録しなくても一部の機能を使えます。',
      n: 1,
    },
    {
      li: '利用者は、アカウントとパスワードを自ら管理し、他人に貸与しないものとします。',
      n: 2,
    },
    {
      li: '本サービスは14歳以上の方が利用できます。18歳未満の方は保護者の同意を得てご利用ください。',
      n: 3,
    },
    { h: '第4条（サービス内容）' },
    {
      li: '本サービスは、韓国旅行の旅程作成、スポットのおすすめ、移動時間の計算、同行者との旅程・位置の共有、スタンプ、口コミの機能を提供します。',
      n: 1,
    },
    {
      li: '営業時間、料金、移動時間、公共交通の到着時刻、航空便の情報、おすすめの内容は参考情報です。公共データや外部サービスから取得または計算した値のため実際と異なる場合があり、大切な予定はご自身でご確認ください。',
      n: 2,
    },
    {
      li: '本サービスは現在無料です。有料機能を設ける場合は、内容と料金を事前に表示し、別途同意をいただきます。',
      n: 3,
    },
    { h: '第5条（外部サービス）' },
    {
      p: '地図アプリ（NAVER Map・カカオマップ・Google マップ）、タクシー配車、LINE共有などの外部サービスに移動した場合は、その外部サービスの規約が適用されます。宿泊・航空券・飲食店の予約や支払いは利用者と各事業者との間の取引であり、運営者はその当事者ではありません。',
    },
    { h: '第6条（口コミと写真）' },
    { li: '利用者が投稿した口コミと写真の権利は利用者に帰属します。', n: 1 },
    {
      li: '利用者は、運営者が本サービス内で口コミと写真を表示し、画面に合わせてサイズを変え、本サービスの紹介に使うことを無償で許諾します。この許諾は、口コミの削除または退会により終了します。',
      n: 2,
    },
    {
      li: '他人の権利を侵害する口コミや法令に反する口コミは、運営者が通知のうえ非表示または削除することがあります。',
      n: 3,
    },
    { h: '第7条（禁止事項）' },
    { p: '利用者は、次の行為をしてはなりません。' },
    { li: '他人のアカウントを使う行為、他人の個人情報を集める行為' },
    { li: '虚偽の口コミ、広告、スパムを投稿する行為' },
    { li: '他人の著作権・肖像権などを侵害する行為' },
    { li: '本人の同意なく他人の位置を見ようとする行為' },
    { li: '本サービスやサーバーに過度な負荷をかけ、運営を妨げる行為' },
    { li: '法令または公序良俗に反する行為' },
    { h: '第8条（利用制限と退会）' },
    {
      li: '利用者はいつでもアプリの設定から退会できます。退会するとプライバシーポリシーに従って情報を削除します。',
      n: 1,
    },
    {
      li: '利用者が第7条に違反した場合、運営者は通知のうえ利用を制限し、またはアカウントを削除することがあります。緊急の場合は先に制限し、後でお知らせします。',
      n: 2,
    },
    { h: '第9条（サービスの変更と中断）' },
    {
      p: '運営者は本サービスを変更または終了することがあり、利用者への影響が大きい場合は30日前までにお知らせします。サーバーの点検、障害、外部サービスの停止などにより、一時的に利用できないことがあります。',
    },
    { h: '第10条（責任）' },
    {
      li: '運営者は、故意または重大な過失がある場合を除き、第4条第2項の参考情報が実際と異なったことによる損害、および第5条の外部サービスで生じた損害について責任を負いません。',
      n: 1,
    },
    {
      li: '本条は、消費者契約法その他の法令により運営者の責任を制限できない場合には適用しません。',
      n: 2,
    },
    { h: '第11条（準拠法と管轄）' },
    {
      p: '本規約は大韓民国法に準拠し、紛争はソウル中央地方法院で解決します。ただし、利用者がお住まいの国の消費者保護法令が利用者にとってより有利な場合は、その法令が優先します。',
    },
    { h: '第12条（お問い合わせ）' },
    { p: 'イ・スンフン・info@sid4d.com・アプリ設定の「ヘルプ・お問い合わせ」' },
  ],
  ko: [
    { h: '제1조 (목적)' },
    {
      p: '이 약관은 이승훈(이하 "운영자")가 제공하는 여행 앱 「ミチクサ韓国(미치쿠사 한국)」(이하 "서비스")를 이용하는 조건을 정합니다.',
    },
    { h: '제2조 (약관의 효력과 변경)' },
    {
      li: '이용자가 서비스를 쓰기 시작하거나 가입하면 이 약관에 동의한 것으로 봅니다.',
      n: 1,
    },
    {
      li: '운영자는 관련 법령을 어기지 않는 범위에서 약관을 바꿀 수 있으며, 시행 7일 전(이용자에게 불리한 변경은 30일 전)에 앱에서 알립니다.',
      n: 2,
    },
    { li: '바뀐 약관에 동의하지 않으면 탈퇴할 수 있습니다.', n: 3 },
    { h: '제3조 (계정)' },
    {
      li: '이용자는 Google, Apple, LINE, 카카오 계정이나 메일 주소로 가입할 수 있습니다. 가입하지 않아도 일부 기능을 쓸 수 있습니다.',
      n: 1,
    },
    {
      li: '이용자는 계정과 비밀번호를 스스로 관리하며, 다른 사람에게 빌려주지 않습니다.',
      n: 2,
    },
    { li: '서비스는 만 14세 이상이 쓸 수 있습니다.', n: 3 },
    { h: '제4조 (서비스 내용)' },
    {
      li: '서비스는 한국 여행 일정 짜기, 장소 추천, 이동 시간 계산, 함께 가는 사람과의 일정·위치 공유, 도장, 후기 기능을 제공합니다.',
      n: 1,
    },
    {
      li: '장소의 영업시간, 가격, 이동 시간, 대중교통 도착 시각, 항공편 정보, 추천 내용은 참고용입니다. 공공데이터와 외부 서비스에서 받아 오거나 계산한 값이라 실제와 다를 수 있으니, 중요한 일정은 직접 확인해 주세요.',
      n: 2,
    },
    {
      li: '서비스는 현재 무료입니다. 유료 기능이 생기면 내용과 요금을 미리 알리고 따로 동의를 받습니다.',
      n: 3,
    },
    { h: '제5조 (외부 서비스)' },
    {
      p: '지도 앱(네이버 지도·카카오맵·Google 지도), 택시 호출, LINE 공유 등 외부 서비스로 넘어가면 그 서비스의 약관이 적용됩니다. 숙소·항공권·식당 예약과 결제는 이용자와 해당 사업자 사이의 일이며, 운영자는 그 당사자가 아닙니다.',
    },
    { h: '제6조 (후기와 사진)' },
    { li: '이용자가 올린 후기와 사진의 권리는 이용자에게 있습니다.', n: 1 },
    {
      li: '이용자는 운영자가 서비스 안에서 후기와 사진을 보여 주고, 화면에 맞게 크기를 바꾸고, 서비스 소개에 쓸 수 있도록 무상으로 허락합니다. 이 허락은 이용자가 후기를 지우거나 탈퇴하면 끝납니다.',
      n: 2,
    },
    {
      li: '다른 사람의 권리를 침해하거나 법령에 어긋나는 후기는 운영자가 알리고 가리거나 지울 수 있습니다.',
      n: 3,
    },
    { h: '제7조 (금지 행위)' },
    { p: '이용자는 다음 행위를 해서는 안 됩니다.' },
    { li: '다른 사람의 계정을 쓰거나 개인정보를 모으는 행위' },
    { li: '거짓 후기, 광고, 스팸을 올리는 행위' },
    { li: '다른 사람의 저작권·초상권 등을 침해하는 행위' },
    { li: '다른 사람의 위치를 본인 동의 없이 보려는 행위' },
    { li: '서비스나 서버에 무리를 주거나 정상 운영을 방해하는 행위' },
    { li: '법령이나 공공질서에 어긋나는 행위' },
    { h: '제8조 (이용 제한과 탈퇴)' },
    {
      li: '이용자는 언제든 앱 설정에서 탈퇴할 수 있습니다. 탈퇴하면 개인정보 처리방침에 따라 정보를 지웁니다.',
      n: 1,
    },
    {
      li: '이용자가 제7조를 어기면 운영자는 알린 뒤 이용을 제한하거나 계정을 지울 수 있습니다. 긴급한 경우에는 먼저 제한하고 나중에 알립니다.',
      n: 2,
    },
    { h: '제9조 (서비스 변경과 중단)' },
    {
      p: '운영자는 서비스를 바꾸거나 중단할 수 있으며, 이용자에게 영향이 큰 경우 30일 전에 알립니다. 서버 점검, 장애, 외부 서비스 중단 등으로 잠시 쓰지 못할 수 있습니다.',
    },
    { h: '제10조 (책임)' },
    {
      li: '운영자는 고의나 중대한 과실이 없는 한, 제4조 2항의 참고 정보가 실제와 달라 생긴 손해나 제5조의 외부 서비스에서 생긴 손해를 책임지지 않습니다.',
      n: 1,
    },
    {
      li: '이 조항은 관련 법령이 운영자의 책임을 제한하지 못하게 정한 경우에는 적용하지 않습니다.',
      n: 2,
    },
    { h: '제11조 (준거법과 관할)' },
    {
      p: '이 약관은 대한민국 법을 따르며, 분쟁은 서울중앙지방법원에서 다룹니다. 다만 이용자가 사는 나라의 소비자 보호 법령이 이용자에게 더 유리하면 그 법령이 우선합니다.',
    },
    { h: '제12조 (문의)' },
    { p: '이승훈 · info@sid4d.com · 앱 설정의 "도움말 · 문의"' },
  ],
  en: [
    { h: '1. Purpose' },
    {
      p: 'These terms set the conditions for using the travel app “Michikusa Kankoku” (“the Service”) provided by Seunghoon Lee (“we”).',
    },
    { h: '2. Agreement and changes' },
    {
      li: 'By starting to use the Service or creating an account, you agree to these terms.',
      n: 1,
    },
    {
      li: 'We may change these terms within the limits of the law. We announce changes in the app at least 7 days before they take effect, or 30 days before for changes that are less favorable to you.',
      n: 2,
    },
    {
      li: 'If you do not agree to the changed terms, you can delete your account.',
      n: 3,
    },
    { h: '3. Accounts' },
    {
      li: 'You can sign up with a Google, Apple, LINE or Kakao account or with an email address. Some features work without an account.',
      n: 1,
    },
    {
      li: 'You are responsible for your account and password and must not let others use them.',
      n: 2,
    },
    {
      li: 'The Service is for people aged 14 and over. Users under 18 need a parent’s or guardian’s consent.',
      n: 3,
    },
    { h: '4. What the Service provides' },
    {
      li: 'The Service helps you plan trips in Korea, suggests places, estimates travel times, lets you share plans and location with companions, and offers stamps and reviews.',
      n: 1,
    },
    {
      li: 'Opening hours, prices, travel times, transit arrival times, flight information and suggestions are for reference only. They come from public data and outside services or are calculated, so they may differ from reality. Please check important plans yourself.',
      n: 2,
    },
    {
      li: 'The Service is currently free. If we add paid features, we will show what they include and what they cost in advance and ask for your separate agreement.',
      n: 3,
    },
    { h: '5. Outside services' },
    {
      p: 'When you move to an outside service such as a map app (NAVER Map, KakaoMap, Google Maps), a taxi app or LINE sharing, that service’s terms apply. Bookings and payments for hotels, flights and restaurants are between you and that business; we are not a party to them.',
    },
    { h: '6. Reviews and photos' },
    { li: 'You keep the rights to the reviews and photos you post.', n: 1 },
    {
      li: 'You give us a free license to show your reviews and photos in the Service, resize them for display, and use them to introduce the Service. The license ends when you delete the review or your account.',
      n: 2,
    },
    {
      li: 'We may hide or delete, with notice, reviews that infringe others’ rights or break the law.',
      n: 3,
    },
    { h: '7. Prohibited conduct' },
    { p: 'You must not:' },
    {
      li: 'use someone else’s account or collect others’ personal information',
    },
    { li: 'post fake reviews, advertising or spam' },
    { li: 'infringe others’ copyright, portrait rights or other rights' },
    { li: 'try to see someone’s location without their consent' },
    {
      li: 'overload the Service or its servers or interfere with its operation',
    },
    { li: 'break the law or public order' },
    { h: '8. Restrictions and account deletion' },
    {
      li: 'You can delete your account at any time in the app’s settings. Your information is then deleted as described in the Privacy Policy.',
      n: 1,
    },
    {
      li: 'If you break section 7, we may restrict your use or delete your account after notice. In urgent cases we restrict first and notify you afterwards.',
      n: 2,
    },
    { h: '9. Changes to and interruption of the Service' },
    {
      p: 'We may change or end the Service and will give 30 days’ notice of changes with a large effect on you. The Service may be temporarily unavailable because of maintenance, outages or outside services stopping.',
    },
    { h: '10. Liability' },
    {
      li: 'Unless we acted intentionally or with gross negligence, we are not liable for losses caused by the reference information in section 4.2 differing from reality, or by outside services under section 5.',
      n: 1,
    },
    {
      li: 'This section does not apply where consumer protection or other laws do not allow us to limit our liability.',
      n: 2,
    },
    { h: '11. Governing law and courts' },
    {
      p: 'These terms are governed by the laws of the Republic of Korea, and disputes go to the Seoul Central District Court. Consumer protection laws of the country where you live apply where they give you more protection.',
    },
    { h: '12. Contact' },
    {
      p: 'Seunghoon Lee · info@sid4d.com · “Help & Contact” in the app’s settings',
    },
  ],
};

/**
 * 화면 언어에 맞는 약관 블록. 중국어(간체·번체)는 일본어 원문을 zh.ts 사전으로 옮겨요 (민 2026-12-17).
 * 한 줄이라도 사전에 없으면 통째로 영어판을 보여 줘요 (일부만 중국어로 섞이지 않게).
 */
export function legalFor(doc: Doc, lang: Lang): LegalBlock[] {
  if (!isZh(lang)) return doc[lang];
  const i = lang === 'zh-Hans' ? 0 : 1;
  let miss = false;
  const z = (t: string) => {
    if (!/[\u3040-\u30ff\u3400-\u9fff]/.test(t)) return t; // 회사 이름 등 일본어 없는 칸은 그대로
    const v = zhLookup(t, i);
    if (v === undefined) miss = true;
    return v ?? t;
  };
  const out = doc.ja.map((b): LegalBlock => {
    if ('h' in b) return { h: z(b.h) };
    if ('p' in b) return { p: z(b.p) };
    if ('li' in b) return { ...b, li: z(b.li) };
    return { table: b.table.map((row) => row.map(z)) };
  });
  return miss ? doc.en : out;
}
