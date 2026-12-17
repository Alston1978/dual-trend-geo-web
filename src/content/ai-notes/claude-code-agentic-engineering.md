---
slug: claude-code-agentic-engineering
category: ai-notes
canonical_path: /ai-notes/claude-code-agentic-engineering/
title_h1: 從 vibe coding 走到代理工程，Claude Code 的最佳實踐差在哪？
seo_title: Claude Code 最佳實踐：從 vibe coding 到代理工程的四層架構
published_date: '2026-12-17'
updated_date: '2026-12-17'
schema_org_type: TechArticle
tags:
- Claude Code
- 代理工程
- vibe coding
- Multi-Agent
- CLAUDE.md
- AI 寫碼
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
- title: claude-code-best-practice
  publisher: GitHub（shanraisshan）
  year: 2025
  url: https://github.com/shanraisshan/claude-code-best-practice
- title: Claude Code documentation
  publisher: Anthropic
  year: 2025
  url: null
seo_geo_summary: vibe coding 靠單次提示產出程式，代理工程則以 CLAUDE.md 專案契約、子代理 Context 隔離、權限邊界與驗證迴圈四層，讓
  Claude Code 的結果跨 session 可重現、可審查，適合多模組與長期維護專案。
answer_first_capsule: 代理工程靠指令檔、子代理隔離、權限邊界與驗證迴圈四層，讓 Claude Code 結果可重現；單次腳本才適合 vibe
  coding。
comparison_table:
  caption: vibe coding 與代理工程在 Claude Code 上的五維比較
  headers:
  - 比較維度
  - vibe coding
  - 代理工程
  rows:
  - - 可重現性
    - 依賴當次提示，跨 session 結果不一致
    - 規則寫在 CLAUDE.md，每次 session 載入同一契約
  - - 可審查性
    - 多半只留最終程式碼
    - 留下指令檔、diff、測試輸出與回報證據
  - - Context 成本
    - 前期低，但長對話易被原始輸出塞滿
    - 子代理隔離長輸出，主對話只收結論
  - - 失敗模式
    - 沒報錯即宣稱完成、規則遺忘、越權改檔
    - 轉包過度、契約過時；需設重試上限與複核
  - - 適用規模
    - 單檔腳本、一次性原型
    - 多模組專案、多人或多代理協作
faqs:
- question: CLAUDE.md 應該寫什麼、不該寫什麼？
  answer: 應該寫長期不變的契約：專案身分、硬規則、驗證指令、可寫路徑與禁止動作。不該寫一次性需求、冗長背景文件或真實金鑰；任務細節放在當次對話或 skill，讓基礎指令保持精簡。
- question: 什麼情況下才值得派子代理，而不是主對話直接做？
  answer: 只有能獨立驗收、互不依賴、寫入範圍不重疊的工作才值得派，例如大範圍搜尋、獨立 code review。相依的實作留在主對話；子代理禁止再轉包，否則容易層層燒
    token 卻零產出。
- question: 如何讓 Claude Code 不在沒跑測試的情況下宣稱完成？
  answer: 把完成定義綁定可機械檢查的條件：在 CLAUDE.md 寫明測試指令，要求回報附測試輸出或 read-back 結果，並由非實作者的 fresh
    context 複核；「沒報錯」不得視為完成。
- question: 權限模式要怎麼設，才能兼顧自主性與安全？
  answer: 在明確邊界內給自主：可寫路徑採白名單，讀取與測試可自動執行；刪除、覆蓋非本次建立的檔案、寄信或發布等對外動作一律先確認。被拒絕的操作要換方法，不是原樣重試。
- question: vibe coding 適合哪些場景，什麼時候必須升級成代理工程流程？
  answer: vibe coding 適合一次性腳本、快速原型與探索。當專案需要跨 session 維護、多人或多代理協作、或產出會直接進正式環境時，就應升級為有契約、權限與驗證迴圈的代理工程流程。
disclaimer: 本文為 AI 系統架構與自動化工程實戰筆記，實際生產部署請依團隊資安規範配置憑證與沙盒權限。
---

> **結論膠囊（Answer-First）：** 代理工程靠指令檔、子代理隔離、權限邊界與驗證迴圈四層，讓 Claude Code 結果可重現；單次腳本才適合 vibe coding。

## 代理工程的四層架構拆解

vibe coding 的核心是「一句提示、看結果、再補一句」，對原型很快，但每次 session 都要重新交代規則。代理工程則把這些隱性規則外部化成可審查的結構，GitHub 專案 shanraisshan/claude-code-best-practice 也以「from vibe coding to agentic engineering」為主軸整理相關做法（此處僅描述該專案宣稱的方向）。

### 第一層：專案指令檔是長期契約

CLAUDE.md（或跨工具共用的 AGENTS.md）應該像 API 契約一樣穩定，只放跨任務不變的內容：

```markdown
# Project Entry
- 可寫路徑：src/、tests/；禁止修改 schemas/
- 驗證指令：npm test && npm run lint
- 硬規則：刪除或覆蓋既有檔案前先列清單確認
- 完成定義：測試全過並附輸出摘要
```

一次性需求放在當次對話，避免指令檔膨脹成每次都要讀的長文。

### 第二層：子代理與 Context 隔離

大範圍搜尋、獨立審查的原始輸出又長又雜，直接進主對話會稀釋注意力。把它們交給子代理，回報只帶「結論＋檔案:行號＋未完成清單」。派工 prompt 至少要有三件套：目標與動機、可機械檢查的驗收條件、回報格式。

### 第三層：權限邊界

用 permission mode 與可寫路徑白名單劃出自主範圍。讀檔、跑測試可放行；刪除、覆蓋非本次建立的檔案、對外寄送或發布，一律先確認。

### 第四層：驗證迴圈

「做的人不驗自己的工」。完成要綁定測試通過、實跑輸出或 read-back 證據，並盡可能由 fresh context 複核。

## 方案對比表

| 比較維度 | vibe coding | 代理工程 |
|---|---|---|
| 可重現性 | 依賴當次提示 | 規則寫進 CLAUDE.md |
| 可審查性 | 多半只留最終程式碼 | 留下 diff、測試輸出與回報 |
| Context 成本 | 長對話易被輸出塞滿 | 子代理隔離長輸出 |
| 失敗模式 | 沒報錯即宣稱完成 | 轉包過度、契約過時 |
| 適用規模 | 單檔腳本、原型 | 多模組、多代理協作 |

## 常見誤區與生產防呆

**誤區一：一段好提示就能穩定交付。** 為什麼會翻車：提示只活在單一 session，換對話或換模型就重猜規則，結果不可重現。防禦做法：把可寫路徑、驗證指令、禁止動作寫進 CLAUDE.md，並版本控管。

**誤區二：程式沒報錯就等於完成。** 為什麼會翻車：腳本可能產出 0 KB 檔案、亂碼或邏輯錯誤，卻不會拋例外。防禦做法：完成定義綁定測試與重開輸出檔，回報必附證據。

**誤區三：子代理越多越好。** 為什麼會翻車：沒有依賴判斷的層層轉包，每一代都重新讀規則、重新探索，token 大量消耗卻零產出；並行寫同一檔案還會互相覆蓋。防禦做法：只派可獨立驗收的工作、明文禁止子代理再轉包、並行任務的寫入範圍不重疊，並設定每層重試上限。

## 常見問題 FAQ

**CLAUDE.md 應該寫什麼？** 長期契約：身分、硬規則、驗證指令、可寫路徑；不放一次性需求與金鑰。

**什麼時候該派子代理？** 工作可獨立驗收、互不依賴、寫入不重疊時才派。

**如何避免沒跑測試就宣稱完成？** 把完成定義綁定測試輸出與 fresh context 複核。

**權限怎麼設？** 可寫路徑白名單，刪除與對外動作先確認。

**vibe coding 何時要升級？** 需要跨 session 維護、多代理協作或進正式環境時。

---

本文為一線開發實務整理，引用之開源專案僅描述其公開宣稱內容，實際效果請依自身環境測試驗證。
