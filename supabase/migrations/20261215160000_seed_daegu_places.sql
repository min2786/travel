-- 대구 샘플 장소 (앱 src/data/daegu.ts CONTENT + scenario.ts NEAR). 후기·도장·일정이 이 id 를 참조해요.
insert into public.places (id,region,kind,name,lat,lng) values
('ap','daegu','fixed','{"ja":"大邱国際空港 到着","ko":"대구국제공항 도착"}'::jsonb,35.8941,128.6589),
('lug','daegu','stay','{"ja":"東城路(トンソンノ)の宿に荷物を預ける","ko":"동성로 숙소에 짐 맡기기"}'::jsonb,35.8694,128.5958),
('co','daegu','stay','{"ja":"宿をチェックアウト","ko":"숙소 체크아웃"}'::jsonb,35.8694,128.5958),
('lunch1','daegu','eat','{"ja":"ランチ・東仁洞(トンインドン)チムカルビ","ko":"점심 · 동인동 찜갈비"}'::jsonb,35.8735,128.6075),
('kundae','daegu','must','{"ja":"近代路地(クンデゴルモク)散策","ko":"근대골목 투어"}'::jsonb,35.8687,128.5868),
('kgs','daegu','must','{"ja":"キム・グァンソク通り","ko":"김광석 다시그리기길"}'::jsonb,35.8598,128.6064),
('apsan','daegu','must','{"ja":"前山(アプサン)展望台ケーブルカー","ko":"앞산전망대 케이블카"}'::jsonb,35.8292,128.5842),
('dinner','daegu','eat','{"ja":"夕食・安芝廊(アンジラン)コプチャン通り","ko":"저녁 · 안지랑 곱창골목"}'::jsonb,35.8398,128.5788),
('oy','daegu','shop','{"ja":"東城路のオリーブヤングでお買い物","ko":"동성로 올리브영 쇼핑"}'::jsonb,35.8686,128.5967),
('h1','daegu','stay','{"ja":"宿に到着","ko":"숙소 도착"}'::jsonb,35.8694,128.5958),
('seomun','daegu','shop','{"ja":"西門市場(ソムンシジャン)","ko":"서문시장 구경"}'::jsonb,35.8695,128.5807),
('lunch2','daegu','eat','{"ja":"ランチ・大邱タロクッパ","ko":"점심 · 대구 따로국밥"}'::jsonb,35.8664,128.5955),
('cafe','daegu','cafe','{"ja":"寿城池(スソンモッ)のカフェ","ko":"수성못 카페"}'::jsonb,35.8287,128.6247),
('bread','daegu','shop','{"ja":"三松(サムソン)パンでおみやげ","ko":"삼송빵집 기념품"}'::jsonb,35.8705,128.5981),
('bag','daegu','stay','{"ja":"宿で荷物を受け取る","ko":"숙소에서 짐 찾기"}'::jsonb,35.8694,128.5958),
('fly','daegu','end','{"ja":"大邱空港から出国","ko":"대구공항 출국"}'::jsonb,35.8941,128.6589)
on conflict (id) do update set name=excluded.name, kind=excluded.kind, lat=excluded.lat, lng=excluded.lng;
insert into public.places (id,region,kind,name,lat,lng) values
('n-fc','daegu','eat','{"ja":"国際線フードコートのビビンバ","ko":"국제선 푸드코트 비빔밥"}'::jsonb,null,null),
('n-cvs','daegu','shop','{"ja":"コンビニ・SIM/交通カード","ko":"편의점 · 유심/교통카드"}'::jsonb,null,null),
('n-fx','daegu','shop','{"ja":"両替所","ko":"환전소"}'::jsonb,null,null),
('n-taxi','daegu','must','{"ja":"タクシー乗り場","ko":"택시 승강장"}'::jsonb,null,null),
('n-sunset','daegu','must','{"ja":"前山 夕日展望台","ko":"앞산 해넘이 전망대"}'::jsonb,null,null),
('n-apcafe','daegu','cafe','{"ja":"前山カフェ通り","ko":"앞산 카페거리"}'::jsonb,null,null),
('n-anjirang','daegu','eat','{"ja":"安芝廊コプチャン通り","ko":"안지랑 곱창골목"}'::jsonb,null,null),
('n-appark','daegu','must','{"ja":"前山公園の散歩道","ko":"앞산공원 산책길"}'::jsonb,null,null),
('n-napjak','daegu','eat','{"ja":"ナプチャクマンドゥの店","ko":"납작만두 가게"}'::jsonb,null,null),
('n-hanok','daegu','cafe','{"ja":"韓屋カフェ","ko":"한옥 카페"}'::jsonb,null,null),
('n-chungna','daegu','must','{"ja":"青蘿の丘","ko":"청라언덕"}'::jsonb,null,null),
('n-yak','daegu','must','{"ja":"薬令市 韓医薬博物館","ko":"약령시 한의약박물관"}'::jsonb,null,null),
('n-suseong','daegu','must','{"ja":"寿城池の夜景","ko":"수성못 야경"}'::jsonb,null,null),
('n-zakka','daegu','shop','{"ja":"東城路の雑貨店","ko":"동성로 소품숍"}'::jsonb,null,null),
('n-83','daegu','must','{"ja":"83タワー 夜景","ko":"83타워 야경"}'::jsonb,null,null)
on conflict (id) do nothing;
