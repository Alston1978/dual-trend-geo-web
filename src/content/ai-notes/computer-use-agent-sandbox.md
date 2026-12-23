---
slug: computer-use-agent-sandbox
category: ai-notes
canonical_path: /ai-notes/computer-use-agent-sandbox/
title_h1: 讓 AI Agent 操作電腦，為什麼一定要跑在隔離的目標機器上？
seo_title: Computer-use Agent 為何要隔離目標機器？沙箱與權限邊界設計
published_date: '2026-12-23'
updated_date: '2026-12-23'
schema_org_type: TechArticle
tags:
- computer-use agent
- AI Agent
- 沙箱隔離
- 提示注入
- 權限邊界
- 自動化架構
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
- title: NVIDIA Open Computer Agent (NOCA)
  publisher: NVIDIA / GitHub
  year: 2026
  url: https://github.com/NVIDIA/NOCA
- title: OWASP Top 10 for Large Language Model Applications
  publisher: OWASP Foundation
  year: 2025
  url: https://owasp.org/www-project-top-10-for-large-language-model-applications/
- title: Computer use tool documentation
  publisher: Anthropic
  year: 2025
  url: null
seo_geo_summary: computer-use agent 以截圖觀察、模型決策、鍵鼠與 shell 動作的迴圈運作，每一步都可能被畫面內容誘導。正確做法是把控制端與目標機器分離，目標機器用可拋棄
  VM 或沙箱、限制掛載與網路出口、憑證不落地，並以快照還原兜底。
answer_first_capsule: computer-use agent 會被畫面內容誘導，務必跑在可拋棄的隔離 VM 並移除主機憑證。
comparison_table:
  caption: computer-use agent 四種執行環境的隔離強度、成本與失敗模式比較
  headers:
  - 方案
  - 隔離強度
  - 啟動延遲與成本
  - 維護複雜度
  - 適用情境
  - 主要失敗模式
  rows:
  - - 本機直跑
    - 無：檔案、網路、憑證全共享
    - 零延遲、零額外成本
    - 低
    - 僅限一次性展示，不建議日常使用
    - 誤刪檔案、瀏覽器 Session 與金鑰外洩
  - - 容器（Docker）
    - 中：共享核心，取決於掛載與網路設定
    - 秒級啟動、成本低
    - 中
    - 瀏覽器與終端任務、CI 內批次執行
    - 掛載家目錄或 Docker socket 導致權限逃逸
  - - 本地或自管 VM
    - 高：獨立核心與檔案系統
    - 分鐘級啟動、需較多記憶體
    - 中高
    - 桌面 GUI 操作、需要快照還原的長任務
    - 映像與快照管理失控、網路未設白名單
  - - 雲端沙箱
    - 高：與內網及主機完全分離
    - 依用量計費、有網路延遲
    - 低至中
    - 多人或多 agent 並行、需要可拋棄環境
    - 資料出境與成本失控、測試帳號權限過大
faqs:
- question: computer-use agent 用 Docker 容器隔離夠嗎，還是一定要 VM？
  answer: 純瀏覽器或終端任務，設定嚴格的容器通常夠用；需要桌面 GUI、要碰較敏感資料或跑長時間任務時，建議用 VM。容器共享主機核心，只要掛載家目錄、Docker
    socket 或開放全網路出口，隔離就會失效，因此容器是否足夠取決於設定，而不是用了容器本身。
- question: Agent 需要登入網站時，帳密與 Session 該怎麼給才不會外洩？
  answer: 給專用的最小權限測試帳號，不要沿用主力帳號的瀏覽器 Session。憑證以短效 Token 或任務開始時注入、結束即撤銷的方式提供，不寫進目標機器的環境變數或檔案。目標機器被提示注入時，能被帶走的就只有這個低價值帳號。
- question: 怎麼防止網頁內容對操作電腦的 agent 做提示注入？
  answer: 無法完全防止，所以設計重點是限制損害範圍。做法包括：網路出口白名單讓資料送不出去、機器上沒有值錢的憑證、破壞性動作（刪檔、付款、送出表單）要求人工確認，並在系統提示中明確告知模型畫面文字屬於不受信任資料。
- question: 什麼情況下不該用 computer-use agent，改用 API 或 CLI 自動化比較好？
  answer: 只要目標系統有穩定的 API 或 CLI，就優先用它們。操作畫面的延遲高、每步都要截圖推論、介面改版就會失效，可靠性與成本都不如 API。computer-use
    agent 適合沒有 API 的舊系統、需要跨多個 GUI 應用的流程，或探索性的一次性任務。
- question: Agent 在隔離機器上把環境弄壞了，怎麼快速還原並保留除錯紀錄？
  answer: 任務開始前建立快照，結束或出錯時直接回滾；除錯資料則不能只存在目標機器上。每一步的截圖、模型決策與執行的指令要即時寫回控制端的日誌，這樣回滾環境後仍能重建事發經過，找出是哪一步被誘導或判斷錯誤。
disclaimer: 本文為 AI 系統架構與自動化工程實戰筆記，實際生產部署請依團隊資安規範配置憑證與沙盒權限。
---

> **結論膠囊（Answer-First）：** computer-use agent 會被畫面內容誘導，務必跑在可拋棄的隔離 VM 並移除主機憑證。

## computer-use agent 的迴圈結構與信任邊界（70%）

computer-use agent 的運作是一個不斷重複的迴圈：**觀察**（截圖、DOM、終端輸出）→ **決策**（模型推論下一步）→ **動作**（滑鼠、鍵盤、shell 指令）。這個迴圈有兩個特性決定了它必須隔離：

1. **輸入不受信任**：模型看到的每一張截圖、每一段網頁文字都會進入 Context，惡意內容可以偽裝成指示，改寫下一步動作。
2. **動作速度快於人類**：一個 `rm -rf` 或一次送出表單，在你看清楚畫面之前就已完成。

因此合理的心智模型是：把 agent 當成「會自己按鍵盤的不受信任程式」。以 NVIDIA 開源的 NOCA 為例，該專案宣稱以 CLI 驅動桌面、瀏覽器與終端工作流，並把動作執行在隔離的目標機器（isolated target machine）上。這個設計把系統切成兩端：

- **控制端**：CLI、模型呼叫、任務設定與日誌，留在你信任的環境。
- **目標機器**：被操作的桌面、瀏覽器與終端，視為隨時可丟棄。

### 三種動作面的權限邊界

- **檔案系統**：只掛載任務需要的資料夾，唯讀優先；不掛家目錄、SSH 金鑰目錄或 Docker socket。
- **網路**：預設拒絕，出口只開任務必要的網域白名單，避免資料被送往任意位置。
- **憑證**：不落地。用短效 Token 與最小權限測試帳號，任務結束即撤銷。
- **狀態**：任務前建立快照，出錯直接回滾，日誌即時寫回控制端。

一個最小可行的容器設定概念如下（僅示意，實際參數依環境調整）：

```bash
docker run --rm \
  --network agent-egress-allowlist \
  --read-only \
  -v ./task-workspace:/workspace \
  --cap-drop ALL \
  agent-target-image
```

### 成本與延遲權衡

本機直跑零成本但零隔離；容器秒級啟動，隔離強度取決於設定；VM 啟動較慢但有獨立核心與快照；雲端沙箱最適合並行與多 agent，但要注意計費與資料出境。若目標系統有穩定 API，直接用 API 通常比操作畫面更便宜、更可靠。

## 方案對比表

| 方案 | 隔離強度 | 啟動延遲與成本 | 維護複雜度 | 適用情境 | 主要失敗模式 |
|---|---|---|---|---|---|
| 本機直跑 | 無 | 零延遲、零額外成本 | 低 | 一次性展示 | 誤刪檔案、憑證外洩 |
| 容器（Docker） | 中 | 秒級、成本低 | 中 | 瀏覽器與終端任務 | 掛載不當導致權限逃逸 |
| 本地或自管 VM | 高 | 分鐘級、記憶體需求高 | 中高 | 桌面 GUI、長任務 | 快照管理失控 |
| 雲端沙箱 | 高 | 依用量計費 | 低至中 | 多 agent 並行 | 成本與資料出境失控 |

## 常見誤區與生產防呆（30%）

### 誤區一：在主力電腦上直接跑，盯著看就好

- **為什麼會翻車**：agent 的動作速度遠快於人類反應，破壞性指令往往在你按下中止前就執行完畢。
- **防禦做法**：改用可拋棄的目標機器，任務前建立快照；刪檔、付款、送出等破壞性動作要求人工確認。

### 誤區二：隔離只是為了防模型出錯

- **為什麼會翻車**：網頁或文件內容可夾帶提示注入，誘導 agent 讀取瀏覽器登入狀態、環境變數或金鑰並送出，攻擊目標是主機上的憑證。
- **防禦做法**：目標機器上不放任何高價值憑證，網路出口設白名單，讓被注入的 agent 既拿不到東西、也送不出去。

### 誤區三：容器就等於完整隔離

- **為什麼會翻車**：容器共享主機核心；掛載家目錄或 Docker socket、開放全網路出口，等於把主機權限原封不動交出去。
- **防禦做法**：移除不必要的 capabilities、唯讀根檔案系統、只掛任務資料夾；處理敏感資料時改用 VM。

## 常見問題 FAQ

**Q：用 Docker 容器隔離夠嗎？**
設定嚴格的容器適合瀏覽器與終端任務；桌面 GUI 或敏感資料建議用 VM。

**Q：登入網站的帳密怎麼給？**
用最小權限測試帳號與短效 Token，不沿用主力帳號 Session。

**Q：怎麼防提示注入？**
無法完全防止，重點是限制損害：出口白名單、憑證不落地、破壞性動作人工確認。

**Q：什麼時候不該用 computer-use agent？**
目標系統有穩定 API 或 CLI 時，優先用 API。

**Q：環境弄壞了怎麼還原？**
回滾任務前快照，並把每步截圖與指令即時寫回控制端日誌。

---

聲明：本文引用之開源專案功能描述以其官方文件宣稱為準，未代表實測背書；文中設定僅為架構示意，請依實際環境與資安政策調整。
