import type { DomainConfig } from '../types';

/**
 * SDK 配置管理
 */
export class ConfigManager {
  private config: DomainConfig;

  constructor(defaultApiBaseUrl = '', defaultIconBaseUrl = '') {
    this.config = {
      apiBaseUrl: defaultApiBaseUrl,
      iconBaseUrl: defaultIconBaseUrl,
      isIconBaseUrlFromParent: false,
      encryptKeyMap: new Map(),
    };
  }

  /**
   * 更新域名配置
   */
  updateDomainConfig(
    apiUrlPrefix?: string,
    iconBaseUrl?: string,
    publicUrlEncryptKeys?: string[]
  ): void {
    if (apiUrlPrefix && typeof apiUrlPrefix === 'string' && apiUrlPrefix.length > 0) {
      this.config.apiBaseUrl = apiUrlPrefix;
    }

    if (iconBaseUrl && typeof iconBaseUrl === 'string' && iconBaseUrl.length > 0) {
      this.config.iconBaseUrl = iconBaseUrl.endsWith('/') ? iconBaseUrl : `${iconBaseUrl}/`;
      this.config.isIconBaseUrlFromParent = true;
    }

    if (publicUrlEncryptKeys && Array.isArray(publicUrlEncryptKeys)) {
      this.config.encryptKeyMap.clear();
      publicUrlEncryptKeys.forEach((key) => {
        const [keyId, keyValue] = key.split(':');
        if (keyId && keyValue) {
          this.config.encryptKeyMap.set(keyId, keyValue);
        }
      });
    }
  }

  getConfig(): DomainConfig {
    return this.config;
  }

  getApiBaseUrl(): string {
    return this.config.apiBaseUrl;
  }

  getIconBaseUrl(): string {
    return this.config.iconBaseUrl;
  }

  isIconBaseUrlFromParent(): boolean {
    return this.config.isIconBaseUrlFromParent;
  }

  getEncryptKeyMap(): Map<string, string> {
    return this.config.encryptKeyMap;
  }
}
