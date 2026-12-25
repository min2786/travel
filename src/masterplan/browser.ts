/** 관리자 사이트 "마스터플랜" 탭용 묶음 진입점. admin/public/masterplan.js 로 묶어서 브라우저에서 같은 엔진을 돌려요. */
import { buildMasterPlans as build, type MasterInput } from './index';
import { relatedRank } from './related';
export { DEFAULT_CONFIG, mergeConfig } from './index';
/** 관리자 시험 돌리기도 앱과 같이 연관 관광지 순위를 써요 */
export const buildMasterPlans = (inp: MasterInput) => build({ related: relatedRank, ...inp });
export { parsePlace } from '../lib/cityCore';
export { districtAt } from '../lib/districts';
export { DISTRICTS } from '../data/districts';
export { fmt, hm } from '../engine/time';
export { computeTimeline } from '../engine';
export { buildCityPlans } from '../lib/cityPlan';
export { layer, activeSources } from './profiles';
export { tagRule, choiceKeys } from './profiles';
export { tagFunnel, tagCounts } from './funnel';
export { mtagsOf, cannotEat, foodText, legBetween } from './day';
export { TAG_DEFS } from './tags';
export { cityMap, neighbors, areaTier } from '../lib/districts';
/** 관리자 시험도 서버와 같은 모듈 점수를 써요 */
export { adPlan, tasteBoost, withLocal } from './modules';
export { checkTransport, DEFAULT_TRANSPORT, movesOf, STOPS } from './transport';
export { railInfo } from './transit';
