---
slug: claude-code-scope-creep-task-contract
category: ai-notes
canonical_path: /ai-notes/claude-code-scope-creep-task-contract/
title_h1: Opus 5.6 越做越多、對話一直壓縮，Token 是這樣燒掉的嗎？
seo_title: Claude Code 範圍擴張與頻繁壓縮：任務契約與驗證方法
published_date: '2026-12-30'
updated_date: '2026-12-30'
schema_org_type: TechArticle
tags:
- Claude Code
- Context 管理
- 任務契約
- Agent 工作流
- Token 成本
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
- title: '[MODEL] Opus 5.6 expands work beyond the request; compactions per day up
    from 33 to 79 vs Opus 5.5 (Issue #119868)'
  publisher: GitHub anthropics/claude-code
  year: 2026
  url: https://github.com/anthropics/claude-code/issues/119868
- title: 'Claude Code Documentation: Memory and Hooks'
  publisher: Anthropic
  year: 2026
  url: null
seo_geo_summary: 有用戶回報 Opus 5.6 擴大任務範圍、每日壓縮由 33 次增至 79 次。本文拆解範圍擴張消耗 Context 的可能機制，提供非目標、完成條件、停手點的任務契約寫法，以及用壓縮紀錄做前後對照的方法。
answer_first_capsule: Agent 越做越多時，先用任務契約寫明非目標、完成條件與停手點，再以同類任務的壓縮次數驗證。
comparison_table:
  caption: 控制 Agent 任務範圍的四種做法比較
  headers:
  - 做法
  - 範圍控制強度
  - 設定與維護成本
  - Context／Token 影響
  - 主要失敗模式
  - 適用任務規模
  rows:
  - - 只給寬鬆需求
    - 低
    - 最低
    - 範圍外讀改可能累積大量輸出
    - 相鄰重構、測試、文件被當成任務
    - 探索性的小型原型
  - - 任務契約（CLAUDE.md 或提示詞）
    - 中
    - 低，需隨任務更新
    - 有機會減少不必要的讀取與驗證
    - 屬文字指引，可能未被完全遵守
    - 日常修 bug、單一功能
  - - 權限設定與 hooks
    - 高，針對工具動作
    - 中，需維護規則
    - 限制動作，但不保證減少讀取
    - 規則過嚴卡住合理修改，或漏掉路徑
    - 敏感目錄、正式環境 repo
  - - 分段執行加 checkpoint
    - 中高
    - 中，需拆任務與寫進度檔
    - 單段 Context 較小
    - 切分不當造成重讀與交接遺漏
    - 跨模組的長任務
faqs:
- question: Claude Code 為什麼會做超出要求的事？
  answer: 常見原因是任務邊界沒寫清楚。缺少非目標與停手點時，相鄰的重構、補測試、改文件都可能被視為任務的一部分。模型版本也可能影響傾向，但需要用固定任務對照才能判斷。
- question: 對話一直自動壓縮，Token 用量一定會變高嗎？
  answer: 不一定，但值得檢查。壓縮次數多通常代表 Context 累積得快，壓縮本身與壓縮後的重讀都可能增加用量。實際成本應以 Token 用量紀錄為準。
- question: CLAUDE.md 要怎麼寫停手條件與完成條件？
  answer: 寫成可檢查的句子。完成條件例如指定測試指令通過並列出改動檔案；停手條件例如需要修改未點名的檔案、新增套件或變更介面時，先回報原因並等待同意。
- question: 怎麼判斷是模型變了，還是任務或設定造成壓縮變多？
  answer: 用同一個 commit、同一份任務與設定分別執行，一次只改模型這一個變因，並重複數次。比較每任務的壓縮次數、改動檔案數與 Token 用量，不要只看單日總量。
- question: 什麼任務不適合用嚴格的範圍限制？
  answer: 探索性除錯、架構盤點與一次性原型不適合一開始就鎖得很緊，因為要改哪裡本身就是待找的答案。可以先只開放讀取，確認方案後再寫明可改範圍。
disclaimer: 本文為 AI 系統架構與自動化工程實戰筆記，實際生產部署請依團隊資安規範配置憑證與沙盒權限。
---

> **結論膠囊（Answer-First）：** Agent 越做越多時，先用任務契約寫明非目標、完成條件與停手點，再以同類任務的壓縮次數驗證。

## 範圍擴張如何吃掉 Context

GitHub 上的 [issue #119868](https://github.com/anthropics/claude-code/issues/119868) 有用戶回報：Opus 5.6 會把工作擴大到要求之外，每日壓縮次數相較 Opus 5.5 由 33 次增至 79 次。這是單一用戶的回報，未經獨立驗證，不能直接推論到所有使用情境。

以機理推論，可能的鏈條是：

1. 範圍擴張，Agent 多讀檔、多改檔、多跑驗證。
2. 工具輸出持續累積在 Context。
3. 觸發自動壓縮，早期內容變成摘要。
4. 限制或決策細節遺失，接著重讀檔案或重做。

### 任務契約三要素

把下面這段放進專案的 `CLAUDE.md`，或直接貼在任務開頭：

```markdown
## Task contract
- Non-goals: no refactoring, no new dependencies, no edits to files not named in the task.
- Done when: the specified test command passes and changed files are listed.
- Stop and report first if: the fix needs files outside scope, a new dependency, or an interface change.
- Long output: write to a file under tmp/ and return only the path and conclusion.
- After compaction: re-read tmp/progress.md before continuing.
```

這些是給模型的指引，不是硬性保證。不能被碰的檔案，應另外用權限設定或 hooks 限制。長任務則拆成小段，每段結束時把進度、已決定事項與下一步寫進 `tmp/progress.md`。

### 記錄壓縮次數

可用 `PreCompact` hook 記下每次自動壓縮的時間，放在專案的 `.claude/settings.json`（設定格式以官方文件為準）：

```json
{
  "hooks": {
    "PreCompact": [
      {
        "matcher": "auto",
        "hooks": [
          { "type": "command", "command": "date >> .claude/compact.log" }
        ]
      }
    ]
  }
}
```

做對照時固定 commit、任務描述與設定，一次只改一個變因。每個任務記下壓縮次數、改動檔案數與 Token 用量，並重複數次再比較。

## 方案對比表

| 做法 | 範圍控制強度 | 設定與維護成本 | Context／Token 影響 | 主要失敗模式 | 適用任務規模 |
|---|---|---|---|---|---|
| 只給寬鬆需求 | 低 | 最低 | 範圍外讀改可能累積大量輸出 | 相鄰重構、測試、文件被當成任務 | 探索性的小型原型 |
| 任務契約（CLAUDE.md 或提示詞） | 中 | 低，需隨任務更新 | 有機會減少不必要的讀取與驗證 | 屬文字指引，可能未被完全遵守 | 日常修 bug、單一功能 |
| 權限設定與 hooks | 高，針對工具動作 | 中，需維護規則 | 限制動作，但不保證減少讀取 | 規則過嚴或漏掉路徑 | 敏感目錄、正式環境 repo |
| 分段執行加 checkpoint | 中高 | 中，需拆任務與寫進度檔 | 單段 Context 較小 | 切分不當造成重讀與交接遺漏 | 跨模組的長任務 |

## 常見誤區與生產防呆

### 任務交代得越寬，Agent 會自己拿捏分寸

- **為什麼會翻車：** 沒有停手點時，相鄰的重構、測試與文件都可能被納入任務。
- **防禦做法：** 明列非目標與完成條件，超出範圍先回報。

### 有自動壓縮就不用管 Context

- **為什麼會翻車：** 壓縮是摘要，限制與決策細節可能遺失。
- **防禦做法：** 範圍與進度寫進檔案，壓縮後先讀回。

### 壓縮次數變多，就能斷定是模型造成的

- **為什麼會翻車：** 任務類型、repo 大小、工具輸出量與使用時數都會干擾比較。
- **防禦做法：** 固定任務與設定做對照，一次只改一個變因。

## 常見問題 FAQ

### Claude Code 為什麼會做超出要求的事？

常見原因是任務邊界沒寫清楚。模型版本也可能影響傾向，但需要對照測試才能判斷。

### 對話一直自動壓縮，Token 用量一定會變高嗎？

不一定，但值得檢查。實際成本以 Token 用量紀錄為準。

### CLAUDE.md 要怎麼寫停手條件與完成條件？

寫成可檢查的句子，例如指定測試通過即結束，需要改未點名檔案時先回報。

### 怎麼判斷是模型變了，還是任務或設定造成的？

固定 commit、任務與設定，只換模型，重複數次後比較每任務指標。

### 什麼任務不適合嚴格的範圍限制？

探索性除錯、架構盤點與一次性原型。可先只開放讀取，確認方案後再劃定可改範圍。

---

聲明：本文引用的壓縮次數來自單一用戶回報，未經獨立驗證；機制說明屬推論，設定方式請以官方最新文件為準。

## 原文出處

- GitHub Discussions：anthropics/claude-code - \[MODEL\] Opus 5.6 expands work beyond the request; compactions per day up from 33 to 79 vs Opus 5.5 — <https://github.com/anthropics/claude-code/issues/119868>
