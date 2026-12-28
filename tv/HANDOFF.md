# 電視網頁版交接紀錄

每次更新請在同一筆提交中更新 tv/index.html 的 TV-Web 版本標記，並在本檔最上方補上版本、改動、介面影響、測試與回復方式。APK 版本獨立管理。

## TV-Web 1.1.0 · 2026-12-28 · 第一階段

- 基準 beb2c0ecb52a14d509da9ec2c5d63316794a0b0b。正式網址 https://jimmy770221-hue.github.io/taipei-window/tv/
- Codex 負責 bayWater 景觀層。新增遠近水波、右岸浪花與日夜反射，沒有換圖。原圖上方、tint 與天氣下方插入透明 WebGL 畫布。沿用單一內嵌腳本，供原有更新檢查比對。
- Claude 維護 APK、天氣與系統。無需新權限、API 或 APK。水面唯讀使用 day/night 圖片、日景亮度、夜景淡入比例、W[wx][1]、curtain、showing、off。陰雨時降低飽和度並取消晴天閃光。維持目前 22:00 到 05:00 黑屏。換底圖或改構圖需重新校準 curves。
- 水面單獨以 1280×720 取樣，僅畫下半部，上限約每秒 15 幀，持續慢幀時降至約 8 幀。背景、關簾、熄燈、煙火期間暫停。WebGL 初始化失敗或失去 context 時保留原圖。
- 已驗證完整腳本語法、桌面 Chrome 軟體 WebGL 搭配正式日夜底圖的像素變化、上半部透明、模擬陰雨調色及暫停恢復。小米電視 WebView 實機效能、實際氣象切換及跨年長播待驗。
- 單次停用可開 https://jimmy770221-hue.github.io/taipei-window/tv/?water=0 。正式回復可 revert 本版提交，如已有後續改動則只移除 bayWater 函式區塊並更新交接紀錄。
