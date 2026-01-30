import { ConfigManager } from '../config';
import { Logger } from '../utils/logger';

/**
 * 加密圖片解密服務
 * 使用 Web Crypto API 進行 AES 解密
 * 
 * 解密流程：
 * 1. fetch 圖片 URL（公開，不需要 Token）
 * 2. 從 response headers 取得加密參數 (iv, algo, keyId)
 * 3. 用父層傳入的金鑰 (publicUrlEncryptKeys) 進行 AES 解密
 */
export class ImageDecryptService {
  private configManager: ConfigManager;
  private logger: Logger;
  private cache = new Map<string, string>();
  private processedImages = new WeakSet<HTMLImageElement>();
  private observer: MutationObserver | null = null;

  constructor(configManager: ConfigManager, logger: Logger) {
    this.configManager = configManager;
    this.logger = logger;
  }

  // ============================================
  // 公開方法
  // ============================================

  /**
   * 啟動自動解密服務
   */
  start(): void {
    if (this.observer) {
      this.logger.debug('圖片解密服務已啟動');
      return;
    }

    this.logger.info('啟動圖片解密服務');
    this.processAllImages();

    this.observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node instanceof HTMLImageElement) {
            this.processImageElement(node);
          } else if (node instanceof HTMLElement) {
            node.querySelectorAll<HTMLImageElement>('img[src]').forEach((img) => {
              this.processImageElement(img);
            });
          }
        });
      });
    });

    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  /**
   * 停止自動解密服務
   */
  stop(): void {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
      this.logger.info('圖片解密服務已停止');
    }
  }

  /**
   * 解密單張圖片
   */
  async decrypt(url: string): Promise<string> {
    if (!url) {
      throw new Error('URL is required');
    }

    // 檢查快取
    if (this.cache.has(url)) {
      this.logger.debug('使用快取:', url);
      return this.cache.get(url)!;
    }

    this.logger.debug('開始解密:', url);

    // 獲取加密圖片（圖片 URL 是公開的，不需要 Token）
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch: ${response.status}`);
    }

    // 取得加密參數
    const encryptedData = await response.arrayBuffer();
    const iv = response.headers.get('x-encrypted-iv');
    const algo = response.headers.get('x-encrypted-algo');
    const keyId = response.headers.get('x-encrypted-key-id');
    const contentType = response.headers.get('x-content-type');

    // 非加密圖片直接返回
    if (!iv || !algo || !keyId) {
      this.logger.debug('非加密圖片:', url);
      this.cache.set(url, url);
      return url;
    }

    // 取得金鑰
    const keyValue = this.configManager.getEncryptKeyMap().get(keyId);
    if (!keyValue) {
      throw new Error(`Unknown key ID: ${keyId}`);
    }

    // Web Crypto API 解密
    const subtleCrypto = window.crypto.subtle;
    if (!subtleCrypto) {
      throw new Error('瀏覽器不支援 Web Crypto API');
    }

    const cryptoKey = await subtleCrypto.importKey(
      'raw',
      Uint8Array.from(atob(keyValue), (c) => c.charCodeAt(0)),
      algo,
      false,
      ['decrypt']
    );

    const decryptedBuffer = await subtleCrypto.decrypt(
      {
        name: algo,
        iv: Uint8Array.from(atob(iv), (c) => c.charCodeAt(0)),
      },
      cryptoKey,
      encryptedData
    );

    // 建立 Blob URL
    const blob = new Blob([decryptedBuffer], { type: contentType || 'image/jpeg' });
    const blobUrl = URL.createObjectURL(blob);

    this.cache.set(url, blobUrl);
    this.logger.debug('解密成功:', url);

    return blobUrl;
  }

  /**
   * 安全解密（失敗返回 null）
   */
  async decryptSafely(url: string): Promise<string | null> {
    try {
      return await this.decrypt(url);
    } catch (error) {
      this.logger.warn('解密失敗:', error);
      return null;
    }
  }

  /**
   * 批次解密
   */
  async decryptBatch(urls: string[]): Promise<(string | null)[]> {
    return Promise.all(urls.map((url) => this.decryptSafely(url)));
  }

  /**
   * 釋放 Blob URL
   */
  revokeBlobUrl(blobUrl: string): void {
    if (blobUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(blobUrl);

      for (const [key, value] of this.cache.entries()) {
        if (value === blobUrl) {
          this.cache.delete(key);
          break;
        }
      }
    }
  }

  /**
   * 清除所有快取
   */
  clearCache(): void {
    for (const blobUrl of this.cache.values()) {
      if (blobUrl.startsWith('blob:')) {
        URL.revokeObjectURL(blobUrl);
      }
    }
    this.cache.clear();
    this.logger.debug('快取已清除');
  }

  // ============================================
  // 私有方法
  // ============================================

  private isEncryptedCdnUrl(url: string): boolean {
    if (!url) return false;
    if (!this.configManager.isIconBaseUrlFromParent()) return false;

    const iconBaseUrl = this.configManager.getIconBaseUrl();
    return iconBaseUrl ? url.startsWith(iconBaseUrl) : false;
  }

  private processAllImages(): void {
    document.querySelectorAll<HTMLImageElement>('img[src]').forEach((img) => {
      this.processImageElement(img);
    });
  }

  private async processImageElement(img: HTMLImageElement): Promise<void> {
    if (this.processedImages.has(img)) return;

    const src = img.getAttribute('src') || '';
    if (!this.isEncryptedCdnUrl(src)) return;

    this.processedImages.add(img);

    try {
      const decryptedUrl = await this.decrypt(src);
      img.src = decryptedUrl;

      const container = img.closest('.reward-icon-container');
      if (container) {
        container.classList.add('loaded');
      }

      this.logger.debug('圖片已解密:', src);
    } catch (error) {
      const container = img.closest('.reward-icon-container');
      if (container) {
        container.classList.add('loaded');
      }

      this.logger.warn('圖片解密失敗:', src, error);
    }
  }
}
