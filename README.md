# @swag/iframe-sdk

SWAG iframe SDK，提供 iframe 認證、API 通訊、加密圖片解密功能。

## 安裝

```bash
npm install @swag/iframe-sdk
```

## 快速開始

```typescript
import { SwagIframeSDK } from '@swag/iframe-sdk';

// 建立 SDK
const sdk = new SwagIframeSDK({
  debug: true,
  timeout: 15000,
});

// 設定回調
sdk.onTokenReceived((token) => {
  console.log('Token 已收到');
  
  // 呼叫 API
  const api = sdk.getAPI();
  api.get('/user/profile').then(console.log);
});

sdk.onAuthTimeout(() => {
  console.error('認證超時');
});

// 啟動 SDK
sdk.init();

// 頁面卸載時清理
window.addEventListener('beforeunload', () => sdk.destroy());
```

## 功能

### 1. iframe 認證

自動處理與父層的 postMessage 通訊：

- 發送 `IFRAME_READY` 訊號
- 接收 `SET_TOKEN` 和 `SET_DOMAIN_CONFIG`
- 內建重試機制和超時處理

```typescript
// 取得 Token
const token = sdk.getToken();

// 取得用戶 ID（從 JWT 解析）
const userId = sdk.getUserId();

// 檢查認證狀態
if (sdk.isAuthenticated()) {
  // ...
}
```

### 2. API 通訊

Bearer Token 認證的 HTTP Client：

```typescript
const api = sdk.getAPI();

// GET
const user = await api.get('/user/profile');

// POST
const result = await api.post('/orders', { items: [...] });

// PUT
await api.put('/user/settings', { theme: 'dark' });

// DELETE
await api.delete('/cart/123');
```

### 3. 圖片解密

自動解密加密 CDN 的圖片：

```typescript
// 自動解密（SDK 初始化時已啟動）
// 頁面上的 <img> 會自動被處理

// 手動解密
const decryptedUrl = await sdk.decryptImage(encryptedUrl);

// 批次解密
const urls = await sdk.decryptImages([url1, url2, url3]);

// 清除快取
sdk.getImageDecrypt().clearCache();
```

## 配置選項

```typescript
interface SDKConfig {
  debug?: boolean;        // 除錯模式，預設 false
  timeout?: number;       // API 超時 (ms)，預設 10000
  logLevel?: LogLevel;    // Log 等級，預設 'info'
  maxRetries?: number;    // 認證重試次數，預設 5
  retryInterval?: number; // 重試間隔 (ms)，預設 2000
  authTimeout?: number;   // 認證超時 (ms)，預設 30000
}
```

## postMessage 協議

### iframe → parent

```typescript
{ type: 'IFRAME_READY' }
```

### parent → iframe

```typescript
// Token
{ type: 'SET_TOKEN', token: 'jwt-token...' }

// 配置
{
  type: 'SET_DOMAIN_CONFIG',
  apiUrlPrefix: 'https://api.example.com',
  iconBaseUrl: 'https://cdn.example.com/',
  publicUrlEncryptKeys: ['keyId:base64Key']
}
```

## 開發

```bash
# 安裝依賴
npm install

# 開發模式
npm run dev

# 編譯
npm run build

# 測試
npm run test

# 型別檢查
npm run type-check
```

## License

MIT
