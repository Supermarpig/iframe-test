/**
 * SWAG iframe SDK
 *
 * @packageDocumentation
 */

// 主 SDK
export { SwagIframeSDK } from './SwagIframeSDK';

// 核心服務
export { AuthManager } from './auth/AuthManager';
export { APIService } from './api/APIService';
export { ImageDecryptService } from './image/ImageDecryptService';

// 配置
export { ConfigManager } from './config';

// 工具
export { Logger } from './utils/logger';

// 型別
export type {
  SDKConfig,
  SDKCallbacks,
  DomainConfig,
  LogLevel,
  PostMessage,
  IframeReadyMessage,
  SetTokenMessage,
  SetDomainConfigMessage,
  APIError,
} from './types';
