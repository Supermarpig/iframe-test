/**
 * SWAG Embedded SDK 型別定義
 */

// ============================================
// postMessage 訊息型別
// ============================================

export interface IframeReadyMessage {
  type: 'IFRAME_READY';
}

export interface SetTokenMessage {
  type: 'SET_TOKEN';
  token: string;
}

export interface SetDomainConfigMessage {
  type?: 'SET_DOMAIN_CONFIG';
  iconBaseUrl?: string;
  apiUrlPrefix?: string;
  publicUrlEncryptKeys?: string[];
}

export type PostMessage = IframeReadyMessage | SetTokenMessage | SetDomainConfigMessage;

// ============================================
// SDK 配置
// ============================================

export interface SDKConfig {
  /** 除錯模式 */
  debug?: boolean;
  /** API 請求超時 (ms)，預設 10000 */
  timeout?: number;
  /** Log 等級 */
  logLevel?: LogLevel;
  /** 最大重試次數，預設 5 */
  maxRetries?: number;
  /** 重試間隔 (ms)，預設 2000 */
  retryInterval?: number;
  /** 認證超時 (ms)，預設 30000 */
  authTimeout?: number;
}

export interface SDKCallbacks {
  /** Token 收到時觸發 */
  onTokenReceived?: (token: string) => void;
  /** 配置收到時觸發 */
  onConfigReceived?: (config: DomainConfig) => void;
  /** 認證超時時觸發 */
  onAuthTimeout?: () => void;
  /** 錯誤發生時觸發 */
  onError?: (error: Error) => void;
}

// ============================================
// 配置型別
// ============================================

export interface DomainConfig {
  apiBaseUrl: string;
  iconBaseUrl: string;
  isIconBaseUrlFromParent: boolean;
  encryptKeyMap: Map<string, string>;
}

// ============================================
// API 型別
// ============================================

export interface APIError {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

// ============================================
// 工具型別
// ============================================

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface InferredOrigin {
  origin: string | null;
  source: 'referrer' | 'url_param' | 'window_name' | 'fallback' | null;
}
