import type { SDKConfig, SDKCallbacks, DomainConfig } from './types';
import { AuthManager } from './auth/AuthManager';
import { APIService } from './api/APIService';
import { ImageDecryptService } from './image/ImageDecryptService';
import { ConfigManager } from './config';
import { Logger } from './utils/logger';

/**
 * SWAG iframe SDK
 *
 * 主要功能：
 * 1. iframe 認證 - 透過 postMessage 與父層通訊取得 Token
 * 2. API 通訊 - Bearer Token 認證的 HTTP Client
 * 3. 圖片解密 - 自動解密加密 CDN 的圖片
 *
 * @example
 * ```typescript
 * const sdk = new SwagIframeSDK({ debug: true });
 *
 * sdk.onTokenReceived((token) => {
 *   const api = sdk.getAPI();
 *   api.get('/user/profile');
 * });
 *
 * sdk.init();
 * ```
 */
export class SwagIframeSDK {
  private config: Required<SDKConfig>;
  private callbacks: SDKCallbacks;
  private logger: Logger;
  private configManager: ConfigManager;
  private authManager: AuthManager | null = null;
  private apiService: APIService | null = null;
  private imageDecryptService: ImageDecryptService | null = null;
  private initialized = false;

  constructor(config: SDKConfig = {}, callbacks: SDKCallbacks = {}) {
    this.config = {
      debug: config.debug ?? false,
      timeout: config.timeout ?? 10000,
      logLevel: config.logLevel ?? 'info',
      maxRetries: config.maxRetries ?? 5,
      retryInterval: config.retryInterval ?? 2000,
      authTimeout: config.authTimeout ?? 30000,
    };

    this.callbacks = callbacks;
    this.logger = new Logger('[IframeSDK]', this.config.debug, this.config.logLevel);
    this.configManager = new ConfigManager();
  }

  // ============================================
  // 初始化
  // ============================================

  /**
   * 初始化 SDK
   */
  async init(): Promise<void> {
    if (this.initialized) {
      this.logger.warn('SDK 已經初始化');
      return;
    }

    this.logger.info('初始化 SDK...');

    // 建立 AuthManager
    this.authManager = new AuthManager(
      this.configManager,
      this.logger,
      {
        onTokenReceived: (token) => {
          this.initAPIService(token);
          this.callbacks.onTokenReceived?.(token);
        },
        onConfigReceived: (config) => {
          // 更新 API Service 的 baseUrl
          if (this.apiService) {
            this.apiService.setBaseUrl(config.apiBaseUrl);
          }
          this.callbacks.onConfigReceived?.(config);
        },
        onAuthTimeout: () => {
          this.callbacks.onAuthTimeout?.();
        },
      },
      this.config
    );

    // 建立圖片解密服務
    this.imageDecryptService = new ImageDecryptService(this.configManager, this.logger);

    // 啟動服務
    this.authManager.start();
    this.imageDecryptService.start();

    this.initialized = true;
    this.logger.info('SDK 初始化完成');
  }

  /**
   * 銷毀 SDK
   */
  destroy(): void {
    this.logger.info('銷毀 SDK...');

    this.authManager?.destroy();
    this.imageDecryptService?.stop();
    this.imageDecryptService?.clearCache();

    this.authManager = null;
    this.apiService = null;
    this.imageDecryptService = null;
    this.initialized = false;
  }

  // ============================================
  // 回調設定
  // ============================================

  /**
   * Token 收到時的回調
   */
  onTokenReceived(callback: (token: string) => void): this {
    this.callbacks.onTokenReceived = callback;
    return this;
  }

  /**
   * 配置收到時的回調
   */
  onConfigReceived(callback: (config: DomainConfig) => void): this {
    this.callbacks.onConfigReceived = callback;
    return this;
  }

  /**
   * 認證超時時的回調
   */
  onAuthTimeout(callback: () => void): this {
    this.callbacks.onAuthTimeout = callback;
    return this;
  }

  /**
   * 錯誤發生時的回調
   */
  onError(callback: (error: Error) => void): this {
    this.callbacks.onError = callback;
    return this;
  }

  // ============================================
  // Getters
  // ============================================

  /**
   * 取得認證管理器
   */
  getAuth(): AuthManager {
    if (!this.authManager) {
      throw new Error('SDK 尚未初始化，請先呼叫 init()');
    }
    return this.authManager;
  }

  /**
   * 取得 API 服務
   */
  getAPI(): APIService | null {
    return this.apiService;
  }

  /**
   * 取得圖片解密服務
   */
  getImageDecrypt(): ImageDecryptService {
    if (!this.imageDecryptService) {
      throw new Error('SDK 尚未初始化，請先呼叫 init()');
    }
    return this.imageDecryptService;
  }

  /**
   * 取得當前配置
   */
  getConfig(): DomainConfig {
    return this.configManager.getConfig();
  }

  /**
   * 取得 Token
   */
  getToken(): string | null {
    return this.authManager?.getToken() ?? null;
  }

  /**
   * 取得用戶 ID
   */
  getUserId(): string | null {
    return this.authManager?.getUserId() ?? null;
  }

  /**
   * 檢查是否已初始化
   */
  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * 檢查是否已認證
   */
  isAuthenticated(): boolean {
    return this.authManager?.isAuthenticated() ?? false;
  }

  // ============================================
  // 便捷方法
  // ============================================

  /**
   * 解密單張圖片
   */
  async decryptImage(url: string): Promise<string> {
    return this.getImageDecrypt().decrypt(url);
  }

  /**
   * 批次解密圖片
   */
  async decryptImages(urls: string[]): Promise<(string | null)[]> {
    return this.getImageDecrypt().decryptBatch(urls);
  }

  // ============================================
  // 私有方法
  // ============================================

  private initAPIService(token: string): void {
    const baseUrl = this.configManager.getApiBaseUrl();
    this.apiService = new APIService(baseUrl, this.logger, token, this.config.timeout);
    this.logger.info('API Service 已初始化', { baseUrl });
  }
}
