import type { SetTokenMessage, SetDomainConfigMessage, SDKConfig } from '../types';
import { ConfigManager } from '../config';
import { Logger } from '../utils/logger';

export interface AuthManagerCallbacks {
  onTokenReceived?: (token: string) => void;
  onConfigReceived?: (config: ReturnType<ConfigManager['getConfig']>) => void;
  onAuthTimeout?: () => void;
}

/**
 * 認證管理器
 * 負責 iframe 與父層的 postMessage 通訊
 */
export class AuthManager {
  private token: string | null = null;
  private userId: string | null = null;
  private parentOrigin: string | null = null;
  private configManager: ConfigManager;
  private logger: Logger;
  private callbacks: AuthManagerCallbacks;

  private readinessSignaled = false;
  private retryTimer: number | null = null;
  private retryCount = 0;
  private timeoutTimer: number | null = null;
  private messageHandler: ((event: MessageEvent) => void) | null = null;

  private readonly maxRetries: number;
  private readonly retryInterval: number;
  private readonly authTimeout: number;

  constructor(
    configManager: ConfigManager,
    logger: Logger,
    callbacks: AuthManagerCallbacks = {},
    config: SDKConfig = {}
  ) {
    this.configManager = configManager;
    this.logger = logger;
    this.callbacks = callbacks;
    this.maxRetries = config.maxRetries ?? 5;
    this.retryInterval = config.retryInterval ?? 2000;
    this.authTimeout = config.authTimeout ?? 30000;

    this.parentOrigin = this.inferParentOrigin();
    this.logger.info('初始化 AuthManager', {
      parentOrigin: this.parentOrigin,
      isInIframe: window.parent !== window,
    });
  }

  /**
   * 啟動認證流程
   */
  start(): void {
    this.setupMessageListener();
    this.setupReadinessSignaling();
  }

  /**
   * 停止認證流程並清理資源
   */
  destroy(): void {
    this.stopRetryMechanism();

    if (this.messageHandler) {
      window.removeEventListener('message', this.messageHandler);
      this.messageHandler = null;
    }

    this.token = null;
    this.userId = null;
  }

  // ============================================
  // 公開方法
  // ============================================

  getToken(): string | null {
    return this.token;
  }

  getUserId(): string | null {
    return this.userId;
  }

  getParentOrigin(): string | null {
    return this.parentOrigin;
  }

  isAuthenticated(): boolean {
    if (!this.parentOrigin) return true; // 離線模式
    return this.token !== null;
  }

  clearToken(): void {
    this.token = null;
    this.userId = null;
    this.readinessSignaled = false;
    this.retryCount = 0;
    this.stopRetryMechanism();
  }

  // ============================================
  // 私有方法：Origin 推斷
  // ============================================

  private inferParentOrigin(): string | null {
    // 優先級 1: document.referrer
    if (document.referrer) {
      try {
        return new URL(document.referrer).origin;
      } catch {
        // 忽略
      }
    }

    // 優先級 2: URL 參數
    const urlParams = new URLSearchParams(window.location.search);
    const parentOrigin = urlParams.get('parent_origin');
    if (parentOrigin) return parentOrigin;

    // 優先級 3: window.name
    if (window.name && window.name.includes('://')) {
      try {
        return new URL(window.name).origin;
      } catch {
        // 忽略
      }
    }

    // Fallback: 開發環境允許 *
    this.logger.warn('無法推斷 parent origin，使用 * 作為 fallback');
    return '*';
  }

  // ============================================
  // 私有方法：訊息監聽
  // ============================================

  private setupMessageListener(): void {
    this.messageHandler = (event: MessageEvent) => {
      // Origin 驗證
      if (this.parentOrigin && this.parentOrigin !== '*' && event.origin !== this.parentOrigin) {
        this.logger.warn(`未授權來源: ${event.origin}，預期: ${this.parentOrigin}`);
        return;
      }

      const { data } = event;

      if (this.isValidTokenMessage(data)) {
        this.handleTokenMessage(data);
      } else if (this.isValidDomainConfigMessage(data)) {
        this.handleDomainConfigMessage(data);
      }
    };

    window.addEventListener('message', this.messageHandler);
  }

  private isValidTokenMessage(data: unknown): data is SetTokenMessage {
    return (
      typeof data === 'object' &&
      data !== null &&
      'type' in data &&
      'token' in data &&
      (data as SetTokenMessage).type === 'SET_TOKEN' &&
      typeof (data as SetTokenMessage).token === 'string' &&
      (data as SetTokenMessage).token.length > 0
    );
  }

  private isValidDomainConfigMessage(data: unknown): data is SetDomainConfigMessage {
    if (typeof data !== 'object' || data === null) return false;

    const msg = data as SetDomainConfigMessage;
    const hasType = 'type' in msg && msg.type === 'SET_DOMAIN_CONFIG';
    const hasDomainConfig =
      ('iconBaseUrl' in msg && typeof msg.iconBaseUrl === 'string') ||
      ('apiUrlPrefix' in msg && typeof msg.apiUrlPrefix === 'string');

    return hasType || hasDomainConfig;
  }

  private handleTokenMessage(data: SetTokenMessage): void {
    this.token = data.token;
    this.userId = this.parseUserIdFromToken(data.token);
    this.stopRetryMechanism();

    this.logger.info('收到 Token', { userId: this.userId });
    this.callbacks.onTokenReceived?.(data.token);
  }

  private handleDomainConfigMessage(data: SetDomainConfigMessage): void {
    this.configManager.updateDomainConfig(
      data.apiUrlPrefix,
      data.iconBaseUrl,
      data.publicUrlEncryptKeys
    );

    this.logger.info('收到 Domain Config', this.configManager.getConfig());
    this.callbacks.onConfigReceived?.(this.configManager.getConfig());
  }

  // ============================================
  // 私有方法：準備訊號
  // ============================================

  private setupReadinessSignaling(): void {
    // 設置超時
    this.timeoutTimer = window.setTimeout(() => {
      if (this.token === null) {
        this.logger.warn('認證超時');
        this.stopRetryMechanism();
        this.callbacks.onAuthTimeout?.();
      }
    }, this.authTimeout);

    // 多重時機發送
    if (document.readyState !== 'loading') {
      this.signalReadiness();
    }

    document.addEventListener('DOMContentLoaded', () => this.signalReadiness());
    setTimeout(() => this.signalReadiness(), 100);
    setTimeout(() => this.startRetryMechanism(), 3000);
  }

  private signalReadiness(): void {
    if (this.readinessSignaled && this.token !== null) return;

    // 廣播至 *
    window.parent.postMessage({ type: 'IFRAME_READY' }, '*');
    this.logger.debug('發送 IFRAME_READY (*)');

    // 指定 origin
    if (this.parentOrigin && this.parentOrigin !== '*') {
      window.parent.postMessage({ type: 'IFRAME_READY' }, this.parentOrigin);
      this.logger.debug(`發送 IFRAME_READY (${this.parentOrigin})`);
    }

    this.readinessSignaled = true;
  }

  private startRetryMechanism(): void {
    if (this.token !== null || this.retryCount >= this.maxRetries) return;

    this.retryCount++;
    this.readinessSignaled = false;
    this.logger.debug(`重試 ${this.retryCount}/${this.maxRetries}`);
    this.signalReadiness();

    if (this.retryCount < this.maxRetries) {
      this.retryTimer = window.setTimeout(() => {
        this.startRetryMechanism();
      }, this.retryInterval);
    }
  }

  private stopRetryMechanism(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.timeoutTimer) {
      clearTimeout(this.timeoutTimer);
      this.timeoutTimer = null;
    }
  }

  // ============================================
  // 私有方法：JWT 解析
  // ============================================

  private parseUserIdFromToken(token: string): string | null {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return null;

      const payload = parts[1];
      const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
      const paddedBase64 = base64 + '='.repeat((4 - (base64.length % 4)) % 4);

      const decoded = JSON.parse(atob(paddedBase64));
      return typeof decoded.sub === 'string' ? decoded.sub : null;
    } catch {
      return null;
    }
  }
}
