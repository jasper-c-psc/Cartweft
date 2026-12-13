# Cartweft 0.7.1

An MIT-licensed commerce prototype. Use test data on a private machine. Requires Node.js 22.18+ with node:sqlite. No npm dependencies.

## 升級說明 · Renaming E-Press to Cartweft

請在原有資料夾升級，保留原有 epress.sqlite、Docker Compose 專案名稱及資料卷。現有店舖網址、商品編號、語言偏好及付款查詢資料沿用原有設定。新版 Mac 啟動器為 Start-Cartweft.command。新商品預設使用 CW- 前綴。

Keep the original installation folder and Compose project name when upgrading. The database filename, Compose service identifier, browser storage keys and optional GitHub export directory retain their historical names for compatibility. Existing merchant names are unchanged.

## First store

On a Mac double-click `Start-Cartweft.command` and leave that Terminal window open. Alternatively run `npm start` and open http://127.0.0.1:3100. Create your shop locally before allowing other people access. The first visitor can claim an unconfigured store. Save the owner key in a password manager. It grants full store access and has no recovery or rotation yet. Use Store admin to sign back in. One browser session selects one shop.

Choose Migration → Import CSV and select sample.csv. Use Design → Customise shop to preview a banner, colours and catalogue layout. Enter an optional delivery fee (0 for free delivery, blank for pickup only) and WhatsApp number including country code. Customers can use the WhatsApp link to start a conversation. Press Publish → Publish & open shop. Add an item, adjust quantity in the cart, then place a pickup or delivery order. Reopen Orders to see it. Stock is reserved immediately. Contact customers manually and collect payment on receipt. Fulfilment records completion only. No tax calculation, carrier booking, automated emails, refunds or cancellations are implemented.

## Publishing and GitHub

Open /admin to resume work. New shops start private. Publish releases a snapshot at /s/your-slug on the current host. Edits including stock adjustments remain drafts until republished. Orders decrement both published and draft quantities for matching SKUs. Close shop hides the catalogue and stops checkout. Existing v0.1 shops remain open on upgrade. Back up the database first. Do not run two instances against one database.

GitHub → Connect GitHub verifies access to an existing owner/repository. Use a short-lived fine-grained token restricted to that repository with Contents read/write. The browser sends it directly to GitHub. Refreshing discards it. Disconnect forgets the repository and token locally. Revoke the token separately on GitHub. Export published shop writes a new JSON file under epress/SHOP/TIMESTAMP.json. This includes photos, public WhatsApp number and pickup text. Check repository visibility first. This is a one-way snapshot, not deployment or a complete private backup.

## Docker

Run `docker compose up -d --build` for a local instance with a separate persistent volume. Use `docker compose down` to stop. For multi-store development start with `MODE=cloud docker compose up -d --build`. The default port is bound to loopback. Publishing here only opens a local storefront. For external access, first complete the production checklist below and configure an HTTPS reverse proxy on the host with SECURE=1. No public domain is provisioned.

## Cloud development

On macOS or Linux, start a separate database with public store registration enabled.

```sh
export SUPPORT_KEY="$(openssl rand -hex 32)"
MODE=cloud PORT=3101 DB=cloud.sqlite npm start
```

Open http://127.0.0.1:3101 in two browser profiles. Each merchant creates a store with its own key and /s/slug address. This runs locally. Hosting, billing, custom domains and 24-hour staffing are operator responsibilities. Switching modes on the same database does not remove existing tenants. The default database is epress.sqlite. Stop the server cleanly before copying the database. If a WAL file remains, make a consistent SQLite backup with the SQLite backup command rather than copying the main file alone. Restore by starting with DB pointing to the saved copy. JSON export is for portability, not automatic restore.

## Migration

Import UTF-8 CSV with the sample header, 1–1000 products per batch, max 2 MB JSON request. Prices are HKD. Matching SKUs replace all product fields including stock. Back up first and pause checkout while migrating. CSV excludes category and description. Use JSON to preserve all fields. Uploaded photos count towards the import size limit. The CSV export prefixes formula-like cells with an apostrophe. Review those fields before reimport. Treat third-party CSV as untrusted text.

For English WooCommerce exports, run `python3 migrate.py woo.csv products.csv` and import products.csv. Supply published simple products with unique SKU, numeric stock and HKD regular price. Only the first HTTPS image link is retained. Images remain on their source server. Sale schedules, variants, customer accounts, descriptions, order history and other fields are excluded. Verify the output before switching stores.

## Integration API

Use the same origin or a trusted server. Send JSON with Content-Type application/json. Never embed owner or support keys in public pages. With the owner key in OWNER_KEY, read all private store data or upsert stock and prices in integer HK cents.

```sh
base=http://127.0.0.1:3100/api
curl -H "Authorization: Bearer $OWNER_KEY" "$base/admin"
curl -H "Authorization: Bearer $OWNER_KEY" -H 'Content-Type: application/json' \
  -d '{"products":[{"sku":"A1","name":"Tea","stock":8,"price":9900}]}' "$base/products"
curl "$base/shop?store=demo"
```

For support, use the operator secret from the cloud process in a trusted shell. Replace demo and the ticket ID as appropriate.

```sh
base=http://127.0.0.1:3101/api
curl -H "Authorization: Bearer $SUPPORT_KEY" "$base/support"
curl -H "Authorization: Bearer $SUPPORT_KEY" -H 'Content-Type: application/json' \
  -d '{"id":1,"reply":"Your import is ready for review."}' "$base/support?store=demo"
```

Each ticket holds one current reply. Merchants reopen Services to refresh. Requests are stored while the server is running. No paging or response guarantee.

## Before public hosting

Run `npm test` for in-memory handler tests. This version uses a single process with one JSON record per shop. Avoid concurrent workers. Add account verification, scoped credentials, recovery and key rotation, per-tenant quotas, transactional order tables and audit logs. Configure TLS with SECURE=1, offsite backups, restore testing, monitoring and privacy controls. Review tenant isolation before admitting real merchants.

Suggested managed service options include paid migration with reconciliation, integration development and staffed support with agreed escalation times. Future extensions could include theme packages, signed webhooks and a plugin API. No third-party code runtime or automatic update service ships yet.

## 繁體中文（香港）

首次開啟預設使用繁體中文。按頁頂的 English 或繁中即可切換，偏好設定儲存在目前瀏覽器。介面語言不會更改商品名稱、商戶填寫的介紹、分類及支援訊息。訂單時間以香港時間顯示。CSV 欄名及 API 欄位繼續使用英文，以兼容現有整合。

升級前先停止伺服器並備份 epress.sqlite。解壓縮後將新版程式放入原有專案資料夾，保留原本資料庫，再重新啟動服務。

## 商店資料 · Store information

在「商戶後台 → 商店資料」填寫公開資料。可輸入公司名稱、介紹、電話、電郵、地址、地圖及社交平台的 HTTPS 連結。WhatsApp 號碼請包括地區碼，只填數字。網店名稱及 WhatsApp 與「設計」頁共用。

營業時間以香港時間顯示。每天可選不顯示、指定時間、休息或全日營業。結束時間早於開始時間會顯示「翌日」。假期及特別安排可補充文字說明。營業時間只供參考，暫停接單請使用「發布 → 暫停營業」。

條款、私隱、退換貨、送貨及自取、付款方式和常見問題均使用純文字，保留換行。留空可隱藏。按「儲存草稿」後前往「發布」預覽及發布。已發布的資料會顯示在網店並包含在 GitHub 匯出檔。結帳時可展開閱讀政策，系統不會要求勾選或記錄同意。

Open Admin → Profile (/admin/profile). Save a draft and review it on Publish before making it public. Store hours use Hong Kong time and do not restrict sales. Leave optional fields blank to remove them on the next release. Policy text is shown at checkout for reference. No acceptance is collected.

## 0.5 商戶後台

已登入的店主開啟首頁會直接進入後台。顧客使用 /s/商店代號。從「設計」調整區塊排序、顯示狀態及公告，或加入最多 20 個自訂圖文區塊。每個圖文區塊可包含標題、內文、HTTPS 圖片及連結。按「發布」預覽草稿並更新網店。商品目錄固定保留，結帳時仍會提供政策文字。收貨安排仍會顯示在確認畫面。

在「商店資料」輸入 WhatsApp 國際號碼及社交平台的 HTTPS 網址，在「設計」開啟社交按鈕。連結會開啟外部平台。顧客管理按電郵分組，不代表已驗證的會員身份。VIP 只作標記。顧客姓名與備註不會發布到網店或 GitHub，但私人 JSON 備份會包含這些資料。

## Payment plugins (test before use)

Cash on receipt is the default. Built-in Stripe Checkout and PayPal Orders adapters use provider-hosted checkout in HKD. Only the host configures credentials. Scope each account to an existing merchant slug. Keep credentials outside the repository, store profile and support tickets. Set the following environment variables in the server's secret configuration. Replace placeholders with sandbox credentials. Never publish the resulting values.

```sh
PUBLIC_ORIGIN=https://shop.example.org
PAYMENT_ACCOUNTS='{"demo":{"live":false,"stripe":"sk_test_REPLACE","paypalId":"REPLACE","paypalSecret":"REPLACE"}}'
```

Use the exact HTTPS origin without a trailing slash. Omit keys for unused providers. Restart the service after provisioning. In 外掛 / Plugins select methods, save the draft, then publish. The setup indicator checks configuration presence only. Test success, rejection, cancellation and stock reconciliation in a private sandbox. Test orders still reserve stock, carry a test label and cannot be fulfilled. Use a separate database for testing. The live flag applies to both providers. Live mode requires live credentials. Do not change credentials or modes with orders pending.

Payment confirmation happens on browser return or via Orders → Check payment. For PayPal, checking an approved order may **capture funds**. The server checks the provider reference, currency and amount before marking payment confirmed. A redirect alone never confirms payment. If the buyer cancels or closes the window the reservation may remain pending. Check the provider dashboard before adjusting stock, as the checkout could still complete. No automatic expiration, webhook reconciliation, online refunds or checkout retry protection is provided. Resolve those gaps, replace the single-process persistence model and verify with actual provider test credentials before public use.

Reference documentation: https://docs.stripe.com/api/checkout/sessions/create and https://developer.paypal.com/api/orders/v2

## 0.6 香港付款方式 · FPS, PayMe, AlipayHK

1. 在商戶後台選「外掛」，按付款方式旁的「設定」。填寫顧客應看到的收款人名稱。使用你的收款服務商准許用於網店及可重複使用的收款碼或 HTTPS 付款連結。FPS 亦可填寫已登記的識別碼、電話或電郵。請勿使用一次性或固定金額的付款要求。
2. 收款碼接受 PNG 或 JPEG，最多 500 KB。平台只顯示你提供的圖片或連結，不會生成、解碼、驗證或自動填入金額。確認收款人、渠道及金額無誤，切勿填入密鑰。任何建立訂單的人都可看到該付款方式的收款資料。
3. 儲存設定後勾選要提供的付款方式，按「儲存草稿」，再到「發布」更新網店。取消勾選並重新發布即可停用，至少保留一種付款方式。舊訂單保留原有收款資料。
4. 顧客落單後按應付港幣金額付款，再提交交易編號。同一瀏覽器分頁可以按「查看付款資料及狀態」重開最近一張香港人手付款訂單。關閉分頁或另下一張人手付款訂單可能失去原有入口。請保留訂單號碼。
5. 「訂單 → 核對入帳」要求商戶在銀行或商戶平台確認收款人、全額入帳及交易編號。輸入實際入帳交易編號及勾選確認後，才可完成訂單。同一間商店的同一渠道不可重複使用交易編號。

These three manual payment options are independent of Stripe and PayPal. They are not sandboxed by the Stripe/PayPal test flag. Real collection details may result in real transfers. No bank or wallet API, automatic reconciliation, refunds or automatic expiry of pending reservations is included. A customer reference is not proof of receipt. Collection details are kept outside public catalogue exports. Private backups contain payment details and must be protected.

## 0.7 搶購及流量保護

升級前確保已保存店主密鑰，先備份資料庫。舊版本的登入 Cookie 不再有效。新版登入使用獨立的七日工作階段，登出時伺服器會撤銷該工作階段。自架版本請在私人網絡完成首次開店，避免空白商店被其他訪客登記。

後台總覽會在載入時顯示等候人數、每單每款上限及 Turnstile 狀態。預設維持一般商店每款 999 件上限，限量發售前可按下列例子修改伺服器環境變數並重啟。

| Setting | Example | Behaviour |
| --- | --- | --- |
| CHECKOUT_RATE | 8 | Per shop, admissions per second and maximum simultaneous checkout handlers. Accepts 1–100. |
| MAX_PER_SKU | 2 | Limit per SKU across all lines of a single order. Accepts 1–999. This is not an identity or household limit. |
| PUBLIC_ORIGIN | https://shop.example.org | Exact origin without a trailing slash. Browser writes from other origins are rejected. |
| SECURE | 1 | Use only on HTTPS. Enables Secure cookies and HSTS. |
| TRUSTED_PROXY_IP | empty | Only set to the exact directly connected proxy address after it overwrites X-Real-IP with a validated client IP. |
| TURNSTILE_SITE_KEY | empty | Public Turnstile key for the shop hostname. |
| TURNSTILE_SECRET | empty | Supply the corresponding secret through the host secret configuration. Never commit secrets. |

Turnstile is off until both keys and PUBLIC_ORIGIN are configured. Registration and checkout then require server validation of the challenge, hostname and action. The checkout verification is reused for identical queue polls for up to 15 minutes. Network or validation failures stop the operation. Test on the intended staging domain first. Never use real payment details for a load rehearsal.

### Queue and client contract

- Checkout is admitted in FIFO cohorts. The oldest eligible group can enter in any order. The queue holds 300 waiting tickets per shop. Clients should poll every two seconds with jitter. A ticket left idle for 20 seconds expires. Closing the dialog stops polling. Background tabs may lose a place. No stock is reserved while waiting.
- POST /api/order now requires a unique cryptographically random requestId of 32–64 lowercase hex characters. Keep it private and reuse the same body and key while retrying a single checkout. The stock and order write is conditional on the store version. A changed payload with the same saved key returns 409. A successful replay returns the original result. A new checkout or browser reload can create a different key.
- HTTP 202 indicates a pending request, with position and retry in seconds. Position zero means payment session creation is pending. HTTP 429 includes Retry-After. The browser automatically polls 202, but 429 requires a later retry. Recheck orders before restarting an interrupted payment.
- Defaults per source IP per minute include 600 total requests, 240 API calls, 10 sign-ins, 6 registrations and 15 new order attempts. Shared networks can hit these limits. Verify the proxy chain before a sale. The server ignores arbitrary forwarded addresses by default.
- Only static files and published product images may be cached publicly. Published images can stay in browser caches for a day after removal. Never put confidential material in published photos. Private API data uses no-store. A bounded in-process catalogue cache is invalidated on store writes.
- This release uses one Node process and a local SQLite database. Queue tickets, rate counters, challenge passes and catalogue caches are in memory and reset on restart. Do not run replicas on one database. Larger stores need shared queue state and a transactional stock ledger. Unpaid reservations still require operator follow-up.

### Public edge checklist

1. Route public HTTPS through a managed edge with DDoS protection and WAF. Restrict direct access to the origin using a private ingress or equivalent controls. Do not expose port 3100 publicly.
2. Bypass edge caching for /api/*, /admin/* and checkout or payment responses. Keep queue polls and payment returns reachable. Rehearse registration, checkout, stock updates and payment reconciliation after any WAF change.
3. Monitor 429, 5xx, queue depth, order latency, memory, database size, available disk, failed payment sessions and unpaid orders. Pause new orders in Publish if stock or payment reconciliation becomes unreliable.
4. Use a staging database to run npm test. The 100-buyer test uses synthetic requests, an in-memory database and simulated admission windows. It does not benchmark network capacity or constitute DDoS protection testing. Test load on infrastructure you control before a public campaign.

References
- https://developers.cloudflare.com/waiting-room/reference/queueing-methods/
- https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
- https://developers.cloudflare.com/ddos-protection/
- https://cheatsheetseries.owasp.org/cheatsheets/Denial_of_Service_Cheat_Sheet.html
- https://docs.stripe.com/api/idempotent_requests
