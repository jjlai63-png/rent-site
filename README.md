# B棟房租帳本 — 前端

這是 GitHub Pages 的靜態前端。帳務資料不在這個 repo，而是在另一個私有 repo，
由 `index.html` 的 `<meta name="rent-data">` 指定；開啟網頁後貼上 fine-grained
token（該 repo 的 Contents: Read and write）即可讀寫。

網站：https://jjlai63-png.github.io/rent-site/

`phone/` 是 iPhone 用的 PWA（Safari →「加入主畫面」）：資料存在手機本身，
第一次開啟時匯入備份檔，不需要 token。
