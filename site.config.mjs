// Single source of truth for site-wide settings.
// Imported by astro.config.mjs, src/**, and scripts/*.mjs (prebuild sync, verify, pack_to_md).

export const SITE_URL = (process.env.GEO_SITE_URL || 'https://dual-trend-geo-web.pages.dev').replace(/\/+$/, '');
export const SITE_NAME = process.env.GEO_SITE_NAME || '雙軌實證知識庫';
export const SITE_LANG = 'zh-Hant-TW';
export const SITE_DESCRIPTION =
  '成分科學 × 配方實務視角的美妝與保健實驗室筆記，以及 AI 系統架構與多代理工程實戰筆記；每篇皆以結論先行、附參考文獻與最後審閱日期。';

export const CATEGORY_ORDER = /** @type {const} */ (['pharma-beauty', 'ai-notes']);

export const TRACKS = {
  'pharma-beauty': {
    category: 'pharma-beauty',
    track: 'pharma',
    schemaOrgType: 'Article',
    label: '藥師美妝研發',
    badge: '成分科學 × 配方實務筆記',
    capsuleLabel: '重點結論膠囊',
    description:
      '用文獻與配方邏輯拆解熱門原料，過濾誇大話術，只留下看得懂的科學重點。',
    defaultDisclaimer:
      '本筆記依公開皮膚科學文獻與台灣現行化粧品法規整理，僅供保養成分與配方科普參考，不涉及醫療診斷或特定商品功效宣稱；肌膚如有異常不適請諮詢皮膚科醫師。',
  },
  'ai-notes': {
    category: 'ai-notes',
    track: 'ai',
    schemaOrgType: 'TechArticle',
    label: 'AI 系統架構筆記',
    badge: 'AI 系統架構實戰筆記',
    capsuleLabel: '架構結論膠囊',
    description:
      'AI 工程實戰筆記：多代理協作、Contract-First 資料契約、自動化管線與 GEO 生成式搜尋優化的架構取捨與踩坑紀錄。',
    defaultDisclaimer:
      '本文為技術實作筆記，內容依撰寫當下的工具版本整理；實際導入前請依官方文件與自身環境驗證。',
  },
};

/** Absolute URL for a site path (path must start with "/"). */
export function absoluteUrl(path) {
  return `${SITE_URL}${path}`;
}
