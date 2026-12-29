---
slug: claude-code-long-task-verification
category: ai-notes
canonical_path: /ai-notes/claude-code-long-task-verification/
title_h1: 測試全綠 App 卻跑不起來，Claude Code 長任務為什麼老是失控？
seo_title: Claude Code 長任務失控怎麼辦？啟動驗證與檢查點設計
published_date: '2026-12-29'
updated_date: '2026-12-29'
schema_org_type: TechArticle
tags:
- Claude Code
- AI 自動化
- Stop Hook
- Subagent
- 啟動驗證
- 長任務設計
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
- title: How to hand Claude Code bigger work
  publisher: Addy Osmani
  year: 2026
  url: null
- title: 'Claude Code Docs: Hooks reference'
  publisher: Anthropic
  year: 2026
  url: https://code.claude.com/docs/en/hooks
seo_geo_summary: 單元測試全數通過，仍可能漏掉啟動流程、環境變數與路由串接的錯誤。本文拆解 Claude Code 長任務的四層驗證設計：完成條件契約、實際啟動驗證、分段檢查點與
  Stop Hook、獨立證偽，並附設定範例、方案對比與防呆做法。
answer_first_capsule: 把「實際啟動 App 並走完關鍵路徑」列為完成條件，再分段設檢查點，適合跨多檔案的 Claude Code 長任務。
comparison_table:
  caption: Claude Code 長任務驗證方案對比（定性比較，非實測數據）
  headers:
  - 驗證方案
  - 能攔截的失敗類型
  - 延遲與 Token 成本
  - 維護複雜度
  - 適用任務規模
  - 主要失敗模式
  rows:
  - - 只跑單元測試
    - 函式邏輯錯誤、已覆蓋的回歸問題
    - 低
    - 低
    - 單一函式或小型修正
    - mock 掩蓋啟動與整合錯誤
  - - 啟動驗證 Skill
    - 啟動失敗、環境變數缺漏、路由未串接
    - 中，取決於啟動時間
    - 中，啟動方式改變時要更新
    - 跨檔案功能與重構
    - 只檢查健康端點，漏掉關鍵路徑
  - - Stop Hook 收尾閘門
    - 未通過既定檢查就宣告完成
    - 中，每次收尾都會執行
    - 中
    - 多階段長任務
    - 達到放行上限，或檢查項目不完整
  - - 獨立 Subagent 證偽
    - 錯誤假設、邊界條件與錯誤請求處理
    - 高，需要額外 Context
    - 中
    - 高風險或跨模組改動
    - 只讀摘要、沒有實際執行程式
  - - 外層 CI 加人工審查
    - 環境差異、權限與難回滾的改動
    - 高，含等待與審查時間
    - 高
    - 準備合併到主分支的改動
    - 改動過大，審查流於形式
faqs:
- question: 單元測試全部通過，為什麼 App 還是無法啟動？
  answer: 因為單元測試通常只驗證隔離的邏輯，不會經過真實的啟動流程。環境變數缺漏、相依服務連不上、路由沒有註冊或建置產物錯誤，都可能被 mock 掩蓋。補救方式是加一支冒煙測試，實際啟動
    App、檢查健康端點，再走完一條關鍵路徑。
- question: 怎麼讓 Claude Code 自己啟動 App 並驗證結果？
  answer: 把啟動指令、健康檢查、關鍵路徑與關閉方式寫成專案 Skill，並要求每次收尾前執行。Addy Osmani 的文章建議用 /run-skill-generator
    建立，再以 /verify 實際驗證；指令是否可用，請以你的 Claude Code 版本為準。沒有這些指令時，也可以自己寫一支腳本，讓 Skill 呼叫它。
- question: Claude Code 的 Stop Hook 怎麼設定，才能擋下未通過測試的收尾又不會無限重試？
  answer: 在 .claude/settings.json 的 Stop 事件掛上檢查腳本，失敗時把原因寫到 stderr 並回傳 exit 2。據 Addy
    Osmani 的文章，連續攔截 8 次後第 9 次會放行，可避免死循環，但也代表未通過的成果仍可能結束任務。因此同一組檢查要在外層 CI 再跑一次。
- question: Claude Code 長任務應該怎麼切檢查點？
  answer: 以「能獨立驗證、能單獨回滾」為單位切，而不是以檔案數或時間切。例如依序切成資料結構、API、介面串接，每段都有自己的驗收指令與 commit。過程中偏離原計畫時，把原因寫進
    implementation-notes.md，方便後續代理與審查者接手。
- question: 什麼情況下不需要用 Subagent 做獨立驗證？
  answer: 改動小、容易回滾，而且已有確定性檢查能完整覆蓋時，就不需要。例如修正文案、調整格式或單一純函式的小修正，直接跑測試與冒煙檢查即可。涉及權限、計費、並行處理或資料遷移時，獨立驗證的額外成本通常比較值得。
disclaimer: 本文為 AI 系統架構與自動化工程實戰筆記，實際生產部署請依團隊資安規範配置憑證與沙盒權限。
---

> **結論膠囊（Answer-First）：** 把「實際啟動 App 並走完關鍵路徑」列為完成條件，再分段設檢查點，適合跨多檔案的 Claude Code 長任務。

Addy Osmani 在《How to hand Claude Code bigger work》中談的核心問題，是如何把更大的任務交給 AI。我的解讀是：長任務能不能交出去，先看專案有沒有一套可重複執行的驗證方式，再看 Prompt 寫得好不好。

以下整理自該文的中文摘要與 Claude Code 的 Hook 機制。範例需要依專案調整，文中的優化數字也屬於原作者示範，不是本文的實測結果。

## 長任務驗證架構怎麼拆？

可以拆成四層：完成條件、啟動驗證、收尾閘門與獨立證偽。每一層處理不同的失敗，少一層就會留下一種盲區。

### 完成條件契約：寫結果，不寫死步驟

「修改匯出模組、加上快取、補測試」描述的是步驟。AI 做完三件事就可能宣告完成，即使匯出結果已經改變。

比較好的寫法，是列出可觀察的結果與不可破壞的約束：

```markdown
## 任務
改善 CSV 匯出效能。

## 完成條件
- 2 萬筆資料的匯出時間低於 100ms
- 輸出內容與修改前一致
- App 可以啟動，健康檢查通過
- 從登入到下載 CSV 的路徑可以走完

## 約束
- 不修改公開 API
- 不新增外部服務
- 無法達成時，回報證據與卡點，不可放寬條件
```

這個例子的效能目標取自原文示範。套用時要換成自己的基準，並固定資料量、機器環境與量測方式，否則數字無法比較。

### 實際啟動驗證：讓 AI 留下證據

單元測試驗證的是隔離邏輯。啟動流程、環境變數、相依服務與路由串接，需要真的把 App 跑起來才看得到。

原文建議以 `/run-skill-generator` 讓 Claude Code 學會專案的啟動方式並寫成 Skill，再用 `/verify` 實際驗證。如果你的版本沒有這些指令，也可以先寫一支冒煙測試腳本：

```bash
#!/usr/bin/env bash
set -euo pipefail

PORT="${PORT:-3000}"
BASE="http://127.0.0.1:${PORT}"

node dist/server.js > smoke.log 2>&1 &
APP_PID=$!
trap 'kill "$APP_PID" 2>/dev/null || true' EXIT

for _ in $(seq 1 30); do
  curl -fsS "$BASE/health" >/dev/null 2>&1 && break
  sleep 1
done

# 確認回應來自這次啟動的程序，而不是殘留的舊程序
kill -0 "$APP_PID"
curl -fsS "$BASE/health" >/dev/null

# 錯誤請求應回傳 400，而不是 500
code=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/orders?limit=abc")
[ "$code" = "400" ]
```

啟動指令、端點與預期狀態碼都是示意，請換成專案的實際值。重點是腳本必須能明確成功或失敗，並留下可回查的紀錄。

### 分段檢查點與 Stop Hook：不讓偏差累積

檢查點應該以「能獨立驗證、能單獨回滾」為單位。每一段完成後執行驗收、建立 commit，再進入下一段。實作偏離計畫時，把原因寫進 `implementation-notes.md`，避免後續代理只看到結果，不知道取捨。

收尾階段可以在 `.claude/settings.json` 掛上 Stop Hook：

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "bash .claude/hooks/stop-check.sh"
          }
        ]
      }
    ]
  }
}
```

對應的檢查腳本如下：

```bash
#!/usr/bin/env bash

if ! npm test > stop-check.log 2>&1; then
  echo "單元測試未通過，請修正後再收尾：" >&2
  tail -n 40 stop-check.log >&2
  exit 2
fi

if ! bash scripts/smoke.sh > stop-check.log 2>&1; then
  echo "App 啟動驗證未通過，請檢查 smoke.log" >&2
  tail -n 40 stop-check.log >&2
  exit 2
fi

exit 0
```

範例假設從專案根目錄執行。`exit 2` 會擋下這次收尾，stderr 的內容則讓 AI 知道該修什麼。據原文所述，連續攔截 8 次後，第 9 次會放行，所以它是收尾閘門，不是合併許可。

### 獨立證偽：不要讓同一個代理認證自己

實作代理帶著自己的假設，回頭檢查時容易沿用同一套推論。比較可靠的做法，是派一個全新 Context 的 Subagent，只提供完成條件、程式碼與啟動方式，並把任務定義為「找出結論不成立的證據」。

它應該實際執行程式、送出錯誤請求，再回報重現指令與結果。只閱讀前一個代理的摘要，不算獨立驗證。

## 長任務驗證方案對比表

以下為定性比較，不是實測數據。

| 驗證方案 | 能攔截的失敗類型 | 延遲與 Token 成本 | 維護複雜度 | 適用任務規模 | 主要失敗模式 |
|---|---|---|---|---|---|
| 只跑單元測試 | 函式邏輯錯誤、已覆蓋的回歸問題 | 低 | 低 | 單一函式或小型修正 | mock 掩蓋啟動與整合錯誤 |
| 啟動驗證 Skill | 啟動失敗、環境變數缺漏、路由未串接 | 中，取決於啟動時間 | 中，啟動方式改變時要更新 | 跨檔案功能與重構 | 只檢查健康端點，漏掉關鍵路徑 |
| Stop Hook 收尾閘門 | 未通過既定檢查就宣告完成 | 中，每次收尾都會執行 | 中 | 多階段長任務 | 達到放行上限，或檢查項目不完整 |
| 獨立 Subagent 證偽 | 錯誤假設、邊界條件與錯誤請求處理 | 高，需要額外 Context | 中 | 高風險或跨模組改動 | 只讀摘要、沒有實際執行程式 |
| 外層 CI 加人工審查 | 環境差異、權限與難回滾的改動 | 高，含等待與審查時間 | 高 | 準備合併到主分支的改動 | 改動過大，審查流於形式 |

小型修正不必啟用全部方案。單元測試加冒煙測試通常是合理起點；任務跨越多個模組，或錯誤難以回滾時，再加入獨立證偽與人工審查。

## 常見誤區與生產防呆

### 誤區：單元測試通過就等於產品可用

- **常見做法：** 看到測試全綠就讓 AI 收尾。
- **為什麼會翻車：** 測試可能使用 mock，也沒有經過真實啟動流程，整合層錯誤不會浮現。
- **防禦做法：** 把啟動 App、通過健康檢查與走完一條關鍵路徑列為必要完成條件。

### 誤區：Prompt 步驟寫得越細，長任務越穩

- **常見做法：** 列出一長串步驟，卻沒有驗收標準。
- **為什麼會翻車：** AI 只能以「步驟做完」判斷完成，前段的偏差會被後段繼承。
- **防禦做法：** 改寫成結果、約束與分段檢查點，並要求無法達成時停下來回報。

### 誤區：掛上 Stop Hook 就能全自動合併

- **常見做法：** Hook 通過後直接 auto-merge。
- **為什麼會翻車：** Hook 有放行上限，也只檢查寫進腳本的項目。
- **防禦做法：** 關閉 auto-merge、保護主分支，在外層 CI 重跑檢查；權限、計費、刪資料與 migration 由人審查。

## 常見問題 FAQ

### 單元測試全部通過，為什麼 App 還是無法啟動？

因為單元測試通常只驗證隔離的邏輯，不會經過真實的啟動流程。環境變數缺漏、相依服務連不上、路由沒有註冊或建置產物錯誤，都可能被 mock 掩蓋。補救方式是加一支冒煙測試，實際啟動 App、檢查健康端點，再走完一條關鍵路徑。

### 怎麼讓 Claude Code 自己啟動 App 並驗證結果？

把啟動指令、健康檢查、關鍵路徑與關閉方式寫成專案 Skill，並要求每次收尾前執行。Addy Osmani 的文章建議用 `/run-skill-generator` 建立，再以 `/verify` 實際驗證；指令是否可用，請以你的 Claude Code 版本為準。沒有這些指令時，也可以自己寫一支腳本，讓 Skill 呼叫它。

### Claude Code 的 Stop Hook 怎麼設定，才能擋下未通過測試的收尾又不會無限重試？

在 `.claude/settings.json` 的 Stop 事件掛上檢查腳本，失敗時把原因寫到 stderr 並回傳 `exit 2`。據 Addy Osmani 的文章，連續攔截 8 次後第 9 次會放行，可避免死循環，但也代表未通過的成果仍可能結束任務。因此同一組檢查要在外層 CI 再跑一次。

### Claude Code 長任務應該怎麼切檢查點？

以「能獨立驗證、能單獨回滾」為單位切，而不是以檔案數或時間切。例如依序切成資料結構、API、介面串接，每段都有自己的驗收指令與 commit。過程中偏離原計畫時，把原因寫進 `implementation-notes.md`，方便後續代理與審查者接手。

### 什麼情況下不需要用 Subagent 做獨立驗證？

改動小、容易回滾，而且已有確定性檢查能完整覆蓋時，就不需要。例如修正文案、調整格式或單一純函式的小修正，直接跑測試與冒煙檢查即可。涉及權限、計費、並行處理或資料遷移時，獨立驗證的額外成本通常比較值得。

---

**聲明：** 本文為技術整理與架構觀點，範例未在你的環境中驗證。Claude Code 的指令與 Hook 行為可能隨版本調整，導入前請查閱官方文件，並先在非生產環境測試。
