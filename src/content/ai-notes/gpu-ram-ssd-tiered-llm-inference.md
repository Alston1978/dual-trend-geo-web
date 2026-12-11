---
slug: gpu-ram-ssd-tiered-llm-inference
category: ai-notes
canonical_path: /ai-notes/gpu-ram-ssd-tiered-llm-inference/
title_h1: 沒有高階顯卡也能跑大模型？GPU、RAM、SSD 分層推論怎麼運作？
seo_title: GPU／RAM／SSD 分層推論原理：本機跑大模型的頻寬瓶頸與防呆
published_date: '2026-12-11'
updated_date: '2026-12-11'
schema_org_type: TechArticle
tags:
- 本機大模型
- LLM推論
- 分層卸載
- 量化
- KV Cache
- Apple Silicon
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
- title: magnitudedev/magnitude
  publisher: GitHub
  year: 2026
  url: https://github.com/magnitudedev/magnitude
- title: 'llama.cpp: LLM inference in C/C++'
  publisher: GitHub
  year: 2023
  url: https://github.com/ggml-org/llama.cpp
seo_geo_summary: 分層推論把模型權重依使用頻率分散在 GPU、系統 RAM 與 SSD，讓一般電腦能載入超出顯存的大模型；但 decode 速度受最慢一層的頻寬限制，權重落到
  SSD 時可能降到每秒個位數 token，較適合批次任務而非即時互動。
answer_first_capsule: 分層推論讓大模型能在一般電腦載入，但速度由最慢一層頻寬決定，適合批次、不一定適合即時互動。
comparison_table:
  caption: 不同權重存放策略的本機推論表現比較（數值為數量級估計，實際以硬體實測為準）
  headers:
  - 權重存放位置
  - 相對可用頻寬
  - 預期解碼速度
  - 首 token 與長 Context
  - 硬體門檻
  - 適用場景與失敗模式
  rows:
  - - 全部在 GPU VRAM
    - 最高（數百 GB/s 以上）
    - 最快，適合互動
    - 佳，但 KV Cache 受顯存上限限制
    - 高階顯卡，成本最高
    - 即時對話；模型或 Context 太大時直接放不下
  - - Apple Silicon 統一記憶體
    - 高，無 PCIe 搬運
    - 中高
    - 佳，記憶體容量決定可用 Context
    - 高記憶體版 Mac
    - 本機開發與互動；記憶體被權重吃滿時效能斷崖
  - - GPU＋系統 RAM 分層
    - 受 RAM 與 PCIe 限制
    - 中等，依卸載比例下降
    - 可接受，卸載越多越慢
    - 中階顯卡＋大容量 RAM
    - 中型模型日常使用；卸載比例過高時速度崩落
  - - GPU／RAM＋SSD 三層
    - 最低（NVMe 約數 GB/s）
    - 低，可能每秒個位數以下
    - prefill 與冷權重讀取延遲明顯
    - 一般電腦即可
    - 離線批次、實驗驗證；長跑散熱降速、互動不可用
  - - 純 CPU＋RAM
    - 受記憶體通道頻寬限制
    - 低到中，依模型大小與量化
    - prefill 較慢
    - 最低
    - 小型量化模型、無顯卡環境；大模型時延遲過高
faqs:
- question: 沒有獨立顯卡，只用 CPU 和 RAM 跑大模型實際速度大概多少？
  answer: 結論：速度大致由記憶體頻寬除以每個 token 需讀取的權重量決定，小型量化模型可能堪用，大模型通常偏慢。實際數字依記憶體通道數、量化位元與模型大小差異很大，建議用自己的硬體與目標
    Context 長度實測 decode tokens/s 與首 token 延遲，不要直接引用他人基準。
- question: 分層推論和量化可以一起用嗎？哪個對速度影響比較大？
  answer: 結論：可以一起用，而且通常應該一起用。量化直接減少每個 token 要搬運的位元組數，常常能讓更多權重留在較快的層級；分層則決定放不下的部分去哪裡。若量化後模型能完整放進
    VRAM 或統一記憶體，效益通常大於任何卸載策略，但要另外驗證量化帶來的品質損失。
- question: 把模型權重放在 SSD 會不會很快把 SSD 寫壞？
  answer: 結論：推論時權重以讀取為主，寫入耗損通常不是主要問題。真正要注意的是長時間大量讀取造成的發熱與降速，以及系統記憶體不足時觸發的 swap 寫入。建議監看
    SSD 溫度與寫入量，並確保權重透過 mmap 唯讀映射而非反覆複製。
- question: Mac 的統一記憶體為什麼跑本機大模型比同等 RAM 的 PC 有優勢？
  answer: 結論：統一記憶體讓 CPU 與 GPU 共用同一塊高頻寬記憶體，權重不必經過 PCIe 在系統 RAM 與顯存之間搬運。對同等容量的 PC 而言，若顯存放不下就得卸載到較慢的系統
    RAM，因此大記憶體 Mac 常能用較高頻寬執行較大模型。但仍受總記憶體容量與 KV Cache 佔用限制。
- question: 怎麼判斷本機部署的速度是否夠用於互動式應用？
  answer: 結論：先訂出使用情境的門檻再實測。互動場景要同時看首 token 延遲與穩定的 decode tokens/s，並以實際會用的 Context
    長度測試，因為 KV Cache 成長可能造成效能斷崖。若達不到門檻，改走批次處理、縮小模型或提高量化程度。
disclaimer: 本文為 AI 系統架構與自動化工程實戰筆記，實際生產部署請依團隊資安規範配置憑證與沙盒權限。
---

> **結論膠囊（Answer-First）：** 分層推論讓大模型能在一般電腦載入，但速度由最慢一層頻寬決定，適合批次、不一定適合即時互動。

## 分層推論的架構拆解：權重、頻寬與 KV Cache

最近 GitHub 上的 magnitude 專案宣稱能把模型分散到 GPU、RAM 與 SSD，讓模型在一般 Mac 與 PC 上執行，並支援 Apple Silicon、NVIDIA、AMD、Intel 或純 CPU。以下拆解這類分層推論的共通機理；該專案的實際表現與跨平台支援，應以你自己的硬體實測驗證。

### 記憶體階層與頻寬算術

LLM 推論分兩階段：prefill 一次處理整段輸入，decode 逐個產生 token。decode 階段每產生一個 token，都必須把當下活躍的權重讀過一輪，因此速度上限可以粗估為：

```text
tokens/s 上限 ≈ 權重所在最慢層的有效頻寬 ÷ 每個 token 需讀取的權重量
```

一般而言，GPU VRAM 頻寬最高，系統 RAM 次之，NVMe SSD 最低，彼此大致相差一個數量級。只要有一部分權重必須從較慢的層級讀取，整體速度就會被那一層拖住。

### 分層卸載與按需載入

分層推論的核心是依使用頻率安排權重位置：

- **熱權重**：每個 token 都會用到的層，優先放 GPU VRAM 或統一記憶體。
- **溫權重**：放系統 RAM，必要時透過 PCIe 送進 GPU。
- **冷權重**：放 SSD，以 mmap 按需映射，再用預取（prefetch）提前讀入，盡量掩蓋 I/O 延遲。

對 MoE 模型而言，每個 token 只啟用部分專家（expert），活躍權重較少，因此較適合分層卸載；但若路由命中的專家剛好在 SSD，延遲就會出現尖峰。

### 量化與 KV Cache 的配合

量化把權重從高精度壓到較少位元，直接減少每個 token 的搬運量，常常是讓模型「從 SSD 回到 RAM、從 RAM 回到 VRAM」最有效的手段。另一方面，KV Cache 會隨 Context 長度線性成長，並與權重爭奪同一塊快速記憶體；Context 拉長後，原本放得下的熱權重可能被擠到較慢層級。

### Apple Silicon 與獨立顯卡的差異

Apple Silicon 的統一記憶體讓 CPU 與 GPU 共用同一塊高頻寬記憶體，省去 PCIe 搬運；獨立顯卡則有更高的 VRAM 頻寬，但容量有限，超出部分必須經 PCIe 卸載。純 CPU 模式門檻最低，適合小型量化模型或無顯卡環境。

## 方案對比表

| 權重存放位置 | 相對可用頻寬 | 預期解碼速度 | 首 token 與長 Context | 硬體門檻 | 適用場景與失敗模式 |
|---|---|---|---|---|---|
| 全部在 GPU VRAM | 最高 | 最快，適合互動 | 佳，但受顯存上限限制 | 高階顯卡 | 即時對話；放不下就無法執行 |
| Apple Silicon 統一記憶體 | 高，無 PCIe 搬運 | 中高 | 佳，容量決定可用 Context | 高記憶體版 Mac | 本機開發；記憶體吃滿時斷崖 |
| GPU＋系統 RAM 分層 | 受 RAM 與 PCIe 限制 | 中等 | 卸載越多越慢 | 中階顯卡＋大 RAM | 中型模型；卸載比例過高時崩落 |
| GPU／RAM＋SSD 三層 | 最低 | 低，可能每秒個位數以下 | 冷權重讀取延遲明顯 | 一般電腦 | 離線批次；長跑降速、互動不可用 |
| 純 CPU＋RAM | 受記憶體通道限制 | 低到中 | prefill 較慢 | 最低 | 小型量化模型；大模型延遲過高 |

## 本機部署的常見誤區與生產防呆

### 誤區：模型能載入、能吐字就等於可用

- **為什麼會翻車：** 冷權重落在 SSD 時，每個 token 都要等 I/O，decode 速度可能掉到每秒個位數以下。批次任務還能接受，互動式應用的使用者體驗會直接崩潰。
- **防禦做法：** 依使用情境先訂出 tokens/s 與首 token 延遲門檻，以實測數字驗收，而不是以「載入成功」驗收。

### 誤區：SSD 夠大就能跑任意大小的模型

- **為什麼會翻車：** 瓶頸是讀取頻寬與隨機讀取延遲，不是容量。長時間大量讀取還可能讓 SSD 發熱降速，系統 RAM 不足時更會觸發 swap。
- **防禦做法：** 先估算量化後模型大小與活躍權重量，確認熱權重能放進快速記憶體；長跑時監看 SSD 溫度、讀取量與 swap 使用。

### 誤區：只看 tokens/s 一個數字

- **為什麼會翻車：** tokens/s 只代表 decode，忽略了 prefill 造成的首 token 延遲、長 Context 下 KV Cache 溢出的效能斷崖，以及量化帶來的品質損失。
- **防禦做法：** 用目標 Context 長度分別量測 prefill 與 decode，並以自己的任務樣本比較量化前後的輸出品質。

```text
# 部署驗收最小清單
1. 量化後模型大小 vs. VRAM／統一記憶體容量
2. 目標 Context 長度下的首 token 延遲
3. 穩定 decode tokens/s（跑超過數分鐘）
4. SSD 溫度與 swap 使用量
5. 量化前後任務品質抽樣比較
```

## 常見問題 FAQ

**沒有獨立顯卡，只用 CPU 和 RAM 跑大模型實際速度大概多少？**
速度大致由記憶體頻寬除以每 token 需讀取的權重量決定；小型量化模型可能堪用，大模型通常偏慢，請以自己的硬體實測。

**分層推論和量化可以一起用嗎？**
可以，而且通常應該一起用。量化減少搬運量，分層決定放不下的部分去哪裡。

**把模型權重放在 SSD 會不會很快把 SSD 寫壞？**
推論以讀取為主，寫入耗損通常不是主因；要注意的是發熱降速與 swap 寫入。

**Mac 的統一記憶體為什麼有優勢？**
它讓 CPU 與 GPU 共用高頻寬記憶體，省去 PCIe 搬運，但仍受總容量與 KV Cache 佔用限制。

**怎麼判斷速度是否夠用於互動式應用？**
先訂門檻，再用實際 Context 長度同時測首 token 延遲與穩定 decode 速度。

---

本文為架構原理整理，文中頻寬與速度僅為數量級估計，不代表任何特定硬體或專案的實測結果；引用的開源專案功能以其官方說明為準，部署前請自行驗證。
