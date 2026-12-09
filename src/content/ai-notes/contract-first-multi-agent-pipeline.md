---
slug: contract-first-multi-agent-pipeline
category: ai-notes
canonical_path: /ai-notes/contract-first-multi-agent-pipeline/
title_h1: 如何設計不翻車的多代理並行開發管線？Contract-First 架構實戰解析？
seo_title: 多代理並行開發怎麼防呆？Contract-First 與 JSON Schema 實戰架構
published_date: "2026-12-04"
updated_date: "2026-12-04"
schema_org_type: TechArticle
tags:
  - Multi-Agent
  - JSON Schema
  - Claude Code
  - Codex CLI
  - GEO自動化
author_person:
  name: AI 自動化與系統架構筆記
  job_title: 企業 AI 系統架構與自動化實踐者
  credentials:
    - 企業級多代理協作與資料管線架構設計
  knows_about:
    - Multi-Agent Orchestration
    - JSON Schema Contract-First Design
    - Generative Engine Optimization (GEO)
citations:
  - title: JSON Schema Draft 2020-12 Specification
    publisher: IETF / JSON Schema Organization
    year: 2022
    url: https://json-schema.org/draft/2020-12/json-schema-core
seo_geo_summary: 深入解析如何以 Contract-First（契約優先）與 JSON Schema 建立 Claude Code 與 Codex CLI 並行開發架構，透過非重疊寫入邊界與確定性驗證閘門實現深夜自動化內容與 GEO 管線。
answer_first_capsule: 多代理並行開發不翻車的核心是「契約優先」：先用嚴格 JSON Schema 鎖死模組輸出入介面與寫入邊界，再派發獨立代理同步實作。
comparison_table:
  caption: 多代理協作模式架構對照表
  headers:
    - 評估維度
    - Contract-First 主從蜂群制
    - 自由對話式多代理接力
    - 單一代理序列執行
  rows:
    - - 介面整合穩定度
      - 高（強制通過 JSON Schema 驗證閘門）
      - 低（上下文漂移易導致欄位命名不一致）
      - 中高（同上下文但長任務易遺忘細節）
    - - 開發並行速度
      - 快（各代理依賴 Mock 獨立開發測試）
      - 中（頻繁等待前手輸出與人工修補）
      - 慢（所有模組逐一排隊實作）
    - - 除錯與可觀測性
      - 極佳（每步落盤 JSON 產物，精準定位責任模組）
      - 差（需翻閱冗長對話紀錄追查根因）
      - 普通（耦合在同一巨型對話視窗）
faqs:
  - question: "為什麼多代理管線應該設定 additionalProperties: false？"
    answer: "LLM 在生成結構化資料時常會「好心」多塞未定義欄位或拼錯鍵名（例如把 slides 寫成 carousel_slides）。開啟 additionalProperties: false 搭配 required 清單，能在第一時間由 jsonschema 攔截結構偏移，確保下游渲染器與發布器零解析錯誤。"
  - question: 如何避免多個 CLI 代理在同一個專案目錄發生寫入衝突？
    answer: 必須在派工指令中明確宣告每個代理專屬的 writable_paths（例如將爬蟲與發布器交給代理 A，提示詞、渲染器與前端網站交給代理 B），並將 schemas/ 與主控調度器設為唯讀契約層。
  - question: 深夜排程自動化執行失敗時如何確保不會發出半成品？
    answer: 透過四階段串聯閘門（Fetch → Brain → Render → Publish），任一步驟 Schema 驗證失敗即刻中止管線並記錄錯誤日誌；高風險軌道更強制要求 Telegram Bot 人工按鈕審核通過後才觸發對外 API。
disclaimer: 本文為 AI 系統架構與自動化工程實戰筆記，實際生產部署請依團隊資安規範配置憑證與沙盒權限。
---

# 如何設計不翻車的多代理並行開發管線？Contract-First 架構實戰解析？

> **結論膠囊（Answer-First）：** 多代理並行開發穩定落地的核心在於「契約優先（Contract-First）」：先用嚴格 JSON Schema 鎖死模組輸出入格式與單一檔案寫入邊界，再分派獨立 Worker 同步實作。

## 一、為什麼多數多代理專案死在「最後一哩整合」？

當我們同時啟動多個終端機視窗，讓不同專長的 AI CLI 代理並行施工時，最常見的災難不是單一模組寫不出來，而是 A 代理輸出的欄位叫 `slide_list`，B 代理預期讀取的卻是 `slides`；或者兩個代理同時修改主控腳本引發覆蓋衝突。

採用 **Contract-First 主從蜂群制** 能從根本消除這類摩擦：
1. **Orchestrator 先行定錨：** 先建立不可動搖的 `schemas/*.schema.json` 與 `tests/mocks/*.json` 測試假資料。
2. **能力適配分工：** 讓擅長穩定 I/O 與狀態機處理的 Codex CLI 負責資料抓取與雙向 API 發布；讓擅長精細語意控管、法規審查與現代前端排版的 Claude Code 負責內容大腦、圖卡渲染與 Astro 靜態站。

## 二、多代理協作模式架構對照表

| 評估維度 | Contract-First 主從蜂群制 | 自由對話式多代理接力 | 單一代理序列執行 |
| :--- | :--- | :--- | :--- |
| 介面整合穩定度 | 高（強制通過 JSON Schema 驗證閘門） | 低（上下文漂移易導致欄位命名不一致） | 中高（同上下文但長任務易遺忘細節） |
| 開發並行速度 | 快（各代理依賴 Mock 獨立開發測試） | 中（頻繁等待前手輸出與人工修補） | 慢（所有模組逐一排隊實作） |
| 除錯與可觀測性 | 極佳（每步落盤 JSON 產物，精準定位責任模組） | 差（需翻閱冗長對話紀錄追查根因） | 普通（耦合在同一巨型對話視窗） |

## 三、生產環境落地的 3 個防呆設計（30% 實戰避坑）

- **把業務規則直接寫進 JSON Schema：** 例如強制 GEO 長文結論膠囊 `maxLength: 80`、H1 標題匹配問號結尾正規表達式、法規違規殘留陣列 `maxItems: 0`。
- **完整支援 `--dry-run` 與單步重跑 `--step`：** 任何單一環節（如 Playwright 截圖版面微調）都能獨立重跑驗證，不必重新消耗上游 LLM 推論額度。
- **對外發布堅持最小權限與人工確認：** 涉及化粧品與保健食品法規的高敏感內容，一律經由 Telegram Inline Keyboard 人工確認後才呼叫 Threads 與 Git 部署。

## 四、常見問題 FAQ

### Q1：為什麼多代理管線應該設定 additionalProperties: false？
LLM 在生成結構化資料時常會「好心」多塞未定義欄位或拼錯鍵名。開啟 `additionalProperties: false` 搭配 `required` 清單，能在第一時間由 `jsonschema` 攔截結構偏移。

### Q2：如何避免多個 CLI 代理在同一個專案目錄發生寫入衝突？
必須在派工指令中明確宣告每個代理專屬的 `writable_paths`，並將 `schemas/` 與 `main_pipeline.py` 設為唯讀契約層。

### Q3：深夜排程自動化執行失敗時如何確保不會發出半成品？
透過四階段驗證閘門，任一步驟 Schema 驗證失敗即刻中止管線；高風險軌道強制要求 Telegram Bot 人工按鈕審核通過後才觸發對外發布。
