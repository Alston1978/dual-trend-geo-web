---
slug: claude-code-memory-md-line-limit
category: ai-notes
canonical_path: /ai-notes/claude-code-memory-md-line-limit/
title_h1: Claude Code 的 MEMORY.md 超過 200 行，為什麼後面的規則沒被讀到？
seo_title: Claude Code MEMORY.md 超過 200 行沒被讀到？目錄化做法
published_date: '2026-12-31'
updated_date: '2026-12-31'
schema_org_type: TechArticle
tags:
- Claude Code
- MEMORY.md
- CLAUDE.md
- Context Window
- AI Agent 記憶架構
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
- title: How Claude remembers your project
  publisher: Claude Code Docs
  year: 2026
  url: https://code.claude.com/docs/en/memory
- title: 'MEMORY.md is too long: what Claude Code''s limit actually counts'
  publisher: DEV Community
  year: 2026
  url: https://dev.to/vellumkasane/memorymd-is-too-long-what-claude-codes-244kb-limit-actually-counts-measured-2lmj
- title: Claude Code memory spec
  publisher: DevelopersIO（Classmethod）
  year: 2026
  url: https://dev.classmethod.jp/articles/claude-code-memory-spec/
- title: Claude Code GitHub issue discussion
  publisher: GitHub anthropics/claude-code
  year: 2026
  url: https://github.com/anthropics/claude-code/issues/25006
seo_geo_summary: Claude Code 開場只載入 MEMORY.md 前 200 行或 25KB，超過的部分不會在開場送進 context。本文說明目錄化記憶架構、主題檔按需讀取的路由寫法，以及
  Mac、Linux 與 PowerShell 的檢查指令。
answer_first_capsule: MEMORY.md 只放目錄並壓在 150 行內，細節拆到主題檔按需讀取，適合長期累積規則的專案。
comparison_table:
  caption: 三種記憶檔放法的取捨比較
  headers:
  - 做法
  - 開場載入內容
  - 規則漏讀風險
  - context window 占用
  - 維護複雜度
  - 主要失敗模式
  rows:
  - - 全部塞進 MEMORY.md
    - 前 200 行或 25KB
    - 超過上限的部分開場漏讀
    - 隨內容增加，到上限為止
    - 初期低，越長越難整理
    - 新規則寫在後段，開場讀不到
  - - MEMORY.md 索引＋主題檔
    - 索引；主題檔需要時才讀
    - 索引在上限內時較低，但仍取決於路由寫得清不清楚
    - 開場占用較小
    - 中，需維護索引與檔案對應
    - 索引沒寫觸發條件，主題檔沒被打開
  - - 規則全搬進 CLAUDE.md
    - 整份載入
    - 沒有 200 行硬性截斷，但內容越長越難被遵循
    - 隨檔案長度持續增加
    - 中，需定期刪減
    - 檔案肥大，重點被稀釋
faqs:
- question: Claude Code 的 MEMORY.md 有行數或大小上限嗎？
  answer: 有。官方文件說明開場只載入 MEMORY.md 前 200 行或 25KB，先到者為準。超過的內容仍保留在檔案裡，只是開場不會送進 context。
- question: 中文寫的 MEMORY.md 會先撞到行數上限還是大小上限？
  answer: 通常會先撞到 200 行，因為中文一行字數少。但這取決於你的寫法，長段落較多的檔案仍可能先碰到大小上限，建議行數與大小都量。
- question: 怎麼檢查自己的 MEMORY.md 有沒有超過載入上限？
  answer: 用指令量行數與大小。Mac 或 Linux 可用 wc，Windows 可用 PowerShell 讀取檔案後計算；行數超過 200 行，就代表後段在開場時讀不到。
- question: 超過 200 行的內容該怎麼拆成主題檔？
  answer: 依使用情境拆，例如部署、API 踩坑各一個檔，放在同資料夾。MEMORY.md 每條只留一行，寫清楚什麼情況要讀哪個檔，改之前先備份原檔。
- question: CLAUDE.md 也會在 200 行之後被截斷嗎？
  answer: 不會。CLAUDE.md 沒有 200 行的硬性截斷，但內容越長越占 context，官方仍建議保持精簡。兩種檔案應分開管理。
disclaimer: 本文為 AI 系統架構與自動化工程實戰筆記，實際生產部署請依團隊資安規範配置憑證與沙盒權限。
---

> **結論膠囊（Answer-First）：** MEMORY.md 只放目錄並壓在 150 行內，細節拆到主題檔按需讀取，適合長期累積規則的專案。

## 架構拆解：開場載入與按需讀取

官方文件說明，Claude Code 在對話開場只載入 `MEMORY.md` 的前 200 行或 25KB，先到者為準。超過的部分仍在檔案裡，但開場不會送給模型。中文一行字數少，通常會先撞到 200 行。

公開的實測筆記指出，大小上限的計算方式可能比較接近字元數而非 bytes。這是第三方觀察，保守做法是行數、字數與檔案大小都檢查。

因此我把 `MEMORY.md` 當成路由表，而不是知識庫：

- 一條一行，整份壓在 150 行內
- 最重要的規則放最上面
- 細節拆到同資料夾的主題檔，需要時才讀
- 每行寫清楚觸發條件與檔名

```markdown
- 改動前先備份原檔
- 部署前 → 讀 deploy.md
- API 被限流時 → 讀 api-pitfalls.md
```

## 檢查與整理流程

Mac／Linux（行數、字數、bytes）：

```bash
for f in ~/.claude/projects/*/memory/MEMORY.md; do echo "$f: $(wc -l < "$f") 行 $(wc -m < "$f") 字 $(wc -c < "$f") bytes"; done
```

Windows PowerShell：

```powershell
Get-ChildItem $HOME\.claude\projects\*\memory\MEMORY.md | % { "$($_.FullName): $([IO.File]::ReadAllLines($_.FullName).Count) 行 $([IO.File]::ReadAllText($_.FullName).Length) 字 $($_.Length) bytes" }
```

手動整理太花時間時，可以直接把這段交給 Claude：

```text
把 MEMORY.md 整理成目錄，一條一行、控制在 150 行內；細節搬到同資料夾的主題檔，目錄那行寫清楚什麼情況要讀哪個檔；最常用的規則放最上面；改之前先備份原檔。
```

整理完請比對備份與新檔案，確認沒有規則在搬移時遺漏。

## 方案對比表

| 做法 | 開場載入內容 | 規則漏讀風險 | context window 占用 | 維護複雜度 | 主要失敗模式 |
|---|---|---|---|---|---|
| 全部塞進 MEMORY.md | 前 200 行或 25KB | 超過上限的部分開場漏讀 | 隨內容增加，到上限為止 | 初期低，越長越難整理 | 後段規則開場讀不到 |
| 索引＋主題檔 | 索引；主題檔需要時才讀 | 索引在上限內時較低，取決於路由寫法 | 開場占用較小 | 中 | 主題檔沒被打開 |
| 全搬進 CLAUDE.md | 整份載入 | 無 200 行硬性截斷，但越長越難遵循 | 隨長度持續增加 | 中 | 重點被稀釋 |

## 常見誤區與防呆

**誤區：規則寫進檔案就一定會被讀到。** 為什麼會翻車：超過載入上限的部分，開場時不會送給模型。防禦做法：定期檢查行數，重要規則放最上面。

**誤區：容量還沒滿就可以繼續塞。** 為什麼會翻車：記憶檔越長，開局光記憶就吃掉越多 context window。防禦做法：索引與細節分層。

**誤區：CLAUDE.md 和 MEMORY.md 的限制一樣。** 為什麼會翻車：CLAUDE.md 沒有 200 行的硬性截斷，套用錯誤假設會管錯重點。防禦做法：兩者都保持精簡，分別管理。

**誤區：拆成主題檔就完成了。** 為什麼會翻車：索引沒寫觸發條件，模型不容易判斷何時該打開。防禦做法：每行用「情境 → 檔名」的格式。

## 常見問題 FAQ

**MEMORY.md 有上限嗎？** 有，開場只載入前 200 行或 25KB，先到者為準。

**中文檔案先撞哪一條？** 通常是 200 行，但仍建議大小一起量。

**超過的內容會被刪掉嗎？** 不會，內容還在檔案裡，只是開場沒有載入。

**CLAUDE.md 也會被截斷嗎？** 沒有 200 行的硬性截斷，但越長越占 context。

---

本文整理自 Claude Code 官方文件與公開技術筆記。載入行為可能隨版本調整，請以官方文件最新內容為準。

## 圖解附錄

![Claude Code 的 MEMORY.md 超過 200 行，為什麼後面的規則沒被讀到？ — 圖 1](/social-cards/2026-12-31_ai_claude-code-memory-md-line-limit/extra_01.jpg)
