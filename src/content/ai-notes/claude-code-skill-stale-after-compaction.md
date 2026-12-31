---
slug: claude-code-skill-stale-after-compaction
category: ai-notes
canonical_path: /ai-notes/claude-code-skill-stale-after-compaction/
title_h1: Skill 明明改好了，Claude 壓縮對話後為何還照舊版做？
seo_title: Claude Code Skill 改了沒生效？壓縮後舊版重播排查
published_date: '2026-12-31'
updated_date: '2026-12-31'
schema_org_type: TechArticle
tags:
- Claude Code
- Agent Skills
- Context Compaction
- 版本驗證
- AI 自動化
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
- title: '[BUG] Skills replayed after compaction use their text from invocation time,
    not the current file'
  publisher: GitHub anthropics/claude-code Issues
  year: 2026
  url: https://github.com/anthropics/claude-code/issues/116135
seo_geo_summary: GitHub issue 回報指出，Claude Code 在 Context 壓縮後重播的 Skill 可能是呼叫當下的舊文字。本文說明檔案與對話快照的差異、重新載入方式，以及用版本標記和行為測試確認新版生效的方法。
answer_first_capsule: 改完 Skill 後請重新呼叫或開新對話並驗證；壓縮後重播的可能是呼叫當下的舊快照。
comparison_table:
  caption: 修改 Skill 後四種處理方式比較
  headers:
  - 做法
  - 新版是否載入
  - 脈絡保留
  - 操作與 Token 成本
  - 主要失敗模式
  rows:
  - - 原對話直接繼續
    - 不保證，壓縮後可能重播舊文字
    - 高
    - 最低
    - 沿用舊規則而不自知
  - - 口頭提醒新規則
    - 只補進提醒的部分
    - 高
    - 低
    - 新舊指令並存而衝突
  - - 重新呼叫 Skill
    - 應載入新版，仍需驗證
    - 高
    - 中，Skill 內容再次進入 Context
    - 舊版殘留干擾判斷
  - - 開新對話再呼叫
    - 舊快照不會帶入，仍需驗證
    - 低，需交接摘要
    - 中到高，需重建脈絡
    - 交接摘要漏掉條件或抄入舊規則
faqs:
- question: 修改 SKILL.md 之後，需要重開 Claude Code 對話嗎？
  answer: 不一定，但至少要重新呼叫 Skill 並驗證。若原對話已累積許多舊版指令，或重新呼叫後行為仍不符合新版，就開新對話。
- question: Context 壓縮後，Skill 內容是從哪裡來的？
  answer: 依 GitHub issue 116135 的回報，重播內容取自呼叫當下的文字，而不是磁碟上的現行檔案。這是使用者回報的行為，可能因版本而異，請以自己的環境實測為準。
- question: 怎麼確認 Claude 現在用的是哪一版 Skill？
  answer: 用版本字串加行為測試。先要求回報目前依據的版本，再出一題只有新版規則才會改變結果的任務；只靠模型自述不足以證明新版已生效。
- question: 重新呼叫 Skill 和開新對話，該選哪一個？
  answer: 脈絡重要且改動小，先重新呼叫；改動推翻舊規則，或任務高風險，就開新對話。新對話要附交接摘要，且摘要不要抄入舊版規則。
- question: 團隊共用的 Skill 更新後，怎麼避免有人還在跑舊規則？
  answer: 讓版本號可見並要求重載。每次改版遞增版本字串、公告變更重點，並要求產出附上版本號，方便事後比對。
disclaimer: 本文為 AI 系統架構與自動化工程實戰筆記，實際生產部署請依團隊資安規範配置憑證與沙盒權限。
---

> **結論膠囊（Answer-First）：** 改完 Skill 後請重新呼叫或開新對話並驗證；壓縮後重播的可能是呼叫當下的舊快照。

## 問題出在兩份不同步的狀態

GitHub 上的 issue 116135 回報：Context 壓縮（compaction）後重播的 Skill，使用的是呼叫當下的文字，而非目前的檔案內容。這是單一回報，本文未取得官方確認，也未自行重現，請把它當成排查假設。

依這個描述，需要分開看兩份狀態：

- **檔案系統**：你剛存檔的最新版 SKILL.md。
- **對話 Context**：呼叫 Skill 那一刻載入的文字快照。

改檔只更新前者。長對話經過壓縮後，若重播的是舊快照，Agent 看起來就像「不聽新規則」。

## 用版本標記做最小可行驗證

在 SKILL.md 放一個版本字串，以及一條容易觀察的規則：

```markdown
skill_version: v1
回覆開頭一律標示 [v1]。
```

驗證步驟：

- 呼叫 Skill，確認回覆帶有 `[v1]`。
- 把檔案改成 `v2`，標示改為 `[v2]`。
- 執行 `/compact` 觸發壓縮。
- 不重新呼叫，直接下一個任務，記錄標示的版本。
- 重新呼叫 Skill，再下同樣任務比較差異。
- 另開新對話做一次對照。

模型自述的版本只能當線索，實際產出是否照新規則做才是判斷依據。

## 方案對比表

| 做法 | 新版是否載入 | 脈絡保留 | 操作與 Token 成本 | 主要失敗模式 |
| --- | --- | --- | --- | --- |
| 原對話直接繼續 | 不保證 | 高 | 最低 | 沿用舊規則而不自知 |
| 口頭提醒新規則 | 只補部分 | 高 | 低 | 新舊指令衝突 |
| 重新呼叫 Skill | 應載入新版，需驗證 | 高 | 中 | 舊版殘留干擾 |
| 開新對話再呼叫 | 不帶舊快照，需驗證 | 低 | 中到高 | 交接摘要遺漏 |

## 常見誤區與防呆

**誤區：檔案存檔了，進行中的對話就會自動套用。**
為什麼會翻車：Context 保存的是載入當下的文字，壓縮後可能原樣重播。
防禦做法：把「改版後重新呼叫」寫進團隊的改版流程。

**誤區：Agent 不照新規則做，就是模型變笨。**
為什麼會翻車：沒確認輸入版本就調整提示詞，容易修錯地方。
防禦做法：先查版本字串，再用新版限定規則測行為。

**誤區：在對話裡反覆提醒就能解決。**
為什麼會翻車：舊版全文與零散提醒並存，模型需要自行取捨。
防禦做法：重新呼叫 Skill；仍不穩定就開新對話，只帶必要的交接摘要。

## 常見問題 FAQ

**修改 SKILL.md 後需要重開對話嗎？**
不一定。先重新呼叫並驗證，行為仍不符再開新對話。

**怎麼確認目前用的是哪一版？**
版本字串加行為測試，兩者一起看。

**團隊共用的 Skill 更新後怎麼辦？**
遞增版本號、公告變更，並要求進行中的對話重新載入。

---

本文依公開的 GitHub issue 整理，屬使用者回報的行為，可能隨 Claude Code 版本更新而改變；實際行為請以官方文件與自行測試為準。

## 原文出處

- GitHub Discussions：anthropics/claude-code - \[BUG\] Skills replayed after compaction use their text from invocation time, not the current file — <https://github.com/anthropics/claude-code/issues/116135>
