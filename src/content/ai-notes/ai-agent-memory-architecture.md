---
slug: ai-agent-memory-architecture
category: ai-notes
canonical_path: /ai-notes/ai-agent-memory-architecture/
title_h1: AI Agent 的記憶怎麼設計，才能真的越用越懂你？
seo_title: AI Agent 記憶設計：Context、向量 RAG 與結構化長期記憶三層架構
published_date: '2026-12-10'
updated_date: '2026-12-10'
schema_org_type: TechArticle
tags:
- AI Agent
- Agent 記憶
- RAG
- 向量資料庫
- Context Engineering
- 長期記憶
author_person:
  name: AI 自動化與系統架構筆記
  job_title: 企業 AI 系統架構與自動化實踐筆記
  credentials:
  - Contract-First 介面契約與驗證閘門設計
  - 多代理協作與可觀測資料管線實作
  knows_about:
  - Multi-Agent Orchestration
  - JSON Schema Contract-First Design
  - Generative Engine Optimization (GEO)
citations:
- title: 'hindsightai/hindsight: Agent Memory That Learns'
  publisher: GitHub
  year: 2026
  url: https://github.com/hindsightai/hindsight
- title: 'Lost in the Middle: How Language Models Use Long Contexts'
  publisher: Transactions of the Association for Computational Linguistics
  year: 2024
  url: https://arxiv.org/abs/2307.03172
seo_geo_summary: AI Agent 記憶應拆成三層：Context Window 管當下任務、向量 RAG 管語意召回、結構化長期記憶以 Schema
  保存偏好與事實。真正決定品質的是寫入抽取、衝突整併與遺忘策略，而不是存了多少對話。
answer_first_capsule: 記憶分三層：Context 管當下、RAG 管召回、結構化記憶管事實，各自定寫入與遺忘規則。
comparison_table:
  caption: Agent 記憶三層架構比較：短期上下文、向量 RAG、結構化長期記憶
  headers:
  - 比較維度
  - 短期上下文（Context）
  - 向量檢索 RAG
  - 結構化長期記憶
  rows:
  - - 寫入成本與延遲
    - 零額外寫入，但每輪都佔 Token
    - 需 embedding，寫入成本低到中
    - 需 LLM 抽取與驗證，寫入成本較高
  - - 檢索精準度
    - 全部可見，但中段資訊易被忽略
    - 語意相似不等於相關，易召回過時片段
    - 依欄位精準查詢，命中明確
  - - 跨 session 持久性
    - 無，session 結束即消失
    - 有，但不分新舊版本
    - 有，可保留版本與時間戳
  - - 維護複雜度
    - 低
    - 中：需去重與衰減
    - 高：需整併、衝突覆蓋與刪除流程
  - - 典型失敗模式
    - Token 爆量、成本上升
    - Context 汙染、新舊矛盾一起注入
    - 抽取錯誤被長期保存
  - - 適用場景
    - 單一任務內的步驟狀態
    - 文件、知識片段的補充證據
    - 使用者偏好、事實、決策紀錄
faqs:
- question: 向量資料庫和結構化長期記憶要怎麼分工？
  answer: 結構化記憶存「確定的事」，向量庫存「可參考的片段」。偏好、事實、決策用 Schema 保存並作為優先查詢來源；向量 RAG 只在結構化記憶不足時補充語意相關的原文證據。
- question: Agent 記憶什麼時候該寫入、什麼時候該忘掉？
  answer: 只在出現可重用的事實、偏好或決策時寫入，並附來源、時間戳與信心度。遺忘則靠 TTL、使用頻率衰減與使用者明確刪除指令，長期未被召回或已被取代的記憶應降權或移除。
- question: 使用者偏好改變時，舊記憶要怎麼處理才不會互相矛盾？
  answer: 以新事實覆蓋舊事實，但保留版本紀錄。整併步驟比對同一主體與屬性，新版本標為有效、舊版本標為已取代，檢索時只注入有效版本，避免兩條互相打架的偏好同時進入
    Context。
- question: 長上下文模型出現後，還需要另外設計記憶層嗎？
  answer: 需要。長 Context 不能跨 session 持久保存，每輪重送成本高，且研究指出模型對長上下文中段資訊的使用效果較差。長 Context
    適合當下任務，跨 session 的偏好與事實仍要獨立記憶層。
- question: Agent 記憶系統要如何避免存到機密或個資？
  answer: 在寫入前加過濾步驟。抽取階段先比對金鑰、Token、帳號、身分證號等樣式並拒絕寫入，個資依用途最小化保存，並提供使用者查詢與刪除自己記憶的指令。
disclaimer: 本文為 AI 系統架構與自動化工程實戰筆記，實際生產部署請依團隊資安規範配置憑證與沙盒權限。
---

> **結論膠囊（Answer-First）：** 記憶分三層：Context 管當下、RAG 管召回、結構化記憶管事實，各自定寫入與遺忘規則。

## 三層記憶架構拆解：寫入、整併與遺忘

很多團隊做 Agent 記憶的第一步，是把對話全部 embedding 後丟進向量資料庫。這能跑起來，但用久了回答會越來越亂。比較穩的做法是把記憶拆成三層，每層只負責一件事。

**短期上下文（Context Window）**：只放當下任務狀態，例如目前步驟、工具回傳結果。任務結束就丟棄，不要讓它無限累積。

**向量檢索 RAG**：負責語意召回原文片段，定位是「補充證據」，不是事實來源。

**結構化長期記憶**：以 Schema 保存使用者偏好、事實與決策，每筆附來源、時間戳與信心度，是檢索時優先查詢的一層。

```json
{
  "subject": "user",
  "attribute": "report_language",
  "value": "zh-TW",
  "source": "session_2026-12-01",
  "confidence": 0.9,
  "status": "active",
  "supersedes": "mem_0142"
}
```

三層之間靠四個策略運作：

- **寫入策略**：由抽取步驟判斷這輪對話是否出現值得記住的事實、偏好或決策，沒有就不寫。
- **整併策略**：定期合併重複記憶，同一主體與屬性只保留一個有效版本，舊版本標為已取代。
- **遺忘策略**：TTL、使用頻率衰減與使用者明確刪除指令三者並用。
- **檢索策略**：先查結構化記憶，再用 RAG 補語意相關片段，並為注入 Context 的記憶設定 Token 預算上限。

hindsightai/hindsight 宣稱以「從經驗中學習」的方式管理 Agent 記憶，可作為參照案例；實際效果仍需依自己的資料與任務實測。

## 方案對比表

| 比較維度 | 短期上下文（Context） | 向量檢索 RAG | 結構化長期記憶 |
|---|---|---|---|
| 寫入成本與延遲 | 零額外寫入，但每輪都佔 Token | 需 embedding，成本低到中 | 需 LLM 抽取與驗證，成本較高 |
| 檢索精準度 | 中段資訊易被忽略 | 語意相似不等於相關 | 依欄位精準查詢 |
| 跨 session 持久性 | 無 | 有，但不分新舊版本 | 有，可保留版本 |
| 維護複雜度 | 低 | 中 | 高 |
| 典型失敗模式 | Token 爆量 | Context 汙染 | 抽取錯誤被長期保存 |
| 適用場景 | 任務內步驟狀態 | 文件與知識片段 | 偏好、事實、決策 |

## 常見誤區與生產防呆

**誤區：把全部對話原文丟進向量庫就等於有記憶。**
為什麼會翻車：向量檢索只看語意相似度，使用者三個月前說「報告用英文」和上週改口「改用中文」會被一起召回，模型拿到兩條矛盾指示，只能猜。
防禦做法：寫入前先抽取成結構化事實，原文只當引用證據；同一屬性採版本覆蓋。

**誤區：記憶越多，回答越準。**
為什麼會翻車：沒有整併與遺忘機制時，重複與過時內容持續累積，檢索結果被噪音稀釋，注入 Context 的 Token 成本同步上升。
防禦做法：設定 TTL 與使用頻率衰減，定期跑整併任務，並監控檢索命中後是否真的被模型採用。

**誤區：長 Context Window 可以取代記憶系統。**
為什麼會翻車：長上下文不能跨 session 持久保存，每輪重送成本高，且研究顯示模型對長上下文中段資訊的利用效果較差。
防禦做法：長 Context 只處理當下任務，跨 session 的偏好與事實交給結構化記憶層。

**誤區：記憶層什麼都收。**
為什麼會翻車：金鑰、Token、個資一旦寫入長期記憶，之後任何檢索都可能把它注入 Context 甚至輸出。
防禦做法：寫入前加樣式過濾與拒寫規則，並提供使用者查詢與刪除自己記憶的指令。

## 常見問題 FAQ

**Q：向量資料庫和結構化長期記憶要怎麼分工？**
結構化記憶存確定的事，向量庫存可參考的片段，檢索時結構化記憶優先。

**Q：Agent 記憶什麼時候該寫入、什麼時候該忘掉？**
只在出現可重用的事實、偏好或決策時寫入；長期未被召回或已被取代的記憶應降權或移除。

**Q：使用者偏好改變時，舊記憶要怎麼處理？**
新事實覆蓋舊事實並保留版本，檢索只注入有效版本。

**Q：長上下文模型出現後，還需要記憶層嗎？**
需要，長 Context 不跨 session 持久且成本高。

**Q：如何避免存到機密或個資？**
寫入前過濾樣式並拒寫，個資最小化保存，提供刪除指令。

---

本文為架構設計筆記，引用之開源專案僅描述其公開宣稱的做法，未代表實測背書；實際效能請依自身資料與任務驗證。
