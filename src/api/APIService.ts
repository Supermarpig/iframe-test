import type { APIError } from '../types';
import { Logger } from '../utils/logger';

/**
 * API 通訊服務
 * 提供統一的 HTTP Client，支援 Bearer Token 認證、超時處理
 */
export class APIService {
  private baseUrl: string;
  private token: string | null;
  private timeout: number;
  private logger: Logger;

  constructor(baseUrl: string, logger: Logger, token?: string, timeout = 10000) {
    this.baseUrl = baseUrl;
    this.token = token ?? null;
    this.timeout = timeout;
    this.logger = logger;
  }

  // ============================================
  // 公開方法
  // ============================================

  getBaseUrl(): string {
    return this.baseUrl;
  }

  setBaseUrl(baseUrl: string): void {
    this.baseUrl = baseUrl;
  }

  setToken(token: string): void {
    this.token = token;
  }

  /**
   * GET 請求
   */
  async get<T>(endpoint: string, params?: Record<string, string>): Promise<T> {
    let url = `${this.baseUrl}${endpoint}`;

    if (params) {
      const searchParams = new URLSearchParams(params);
      url += `?${searchParams.toString()}`;
    }

    return this.request<T>('GET', url);
  }

  /**
   * POST 請求
   */
  async post<T, B = unknown>(endpoint: string, body: B): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    return this.request<T>('POST', url, body);
  }

  /**
   * PUT 請求
   */
  async put<T, B = unknown>(endpoint: string, body: B): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    return this.request<T>('PUT', url, body);
  }

  /**
   * DELETE 請求
   */
  async delete<T>(endpoint: string): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    return this.request<T>('DELETE', url);
  }

  /**
   * POST FormData（用於檔案上傳）
   */
  async postFormData<T>(endpoint: string, formData: FormData): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    const response = await this.fetchWithTimeout(url, {
      method: 'POST',
      headers: this.getHeaders(false), // 不設 Content-Type，讓瀏覽器自動處理
      body: formData,
    });

    if (!response.ok) {
      throw await this.handleApiError(response, `POST ${endpoint}`);
    }

    return response.json();
  }

  // ============================================
  // 私有方法
  // ============================================

  private async request<T>(method: string, url: string, body?: unknown): Promise<T> {
    const options: RequestInit = {
      method,
      headers: this.getHeaders(),
    };

    if (body !== undefined) {
      options.body = JSON.stringify(body);
    }

    this.logger.debug(`${method} ${url}`, body);

    const response = await this.fetchWithTimeout(url, options);

    if (!response.ok && response.status !== 202) {
      throw await this.handleApiError(response, `${method} ${url}`);
    }

    const data = await response.json();
    this.logger.debug(`${method} ${url} - SUCCESS`, data);

    return data;
  }

  private getHeaders(includeContentType = true): HeadersInit {
    const headers: HeadersInit = {};

    if (includeContentType) {
      headers['Content-Type'] = 'application/json';
    }

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    return headers;
  }

  private async fetchWithTimeout(url: string, options: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });
      return response;
    } catch (error) {
      if ((error as Error).name === 'AbortError') {
        throw new Error(`請求超時: ${url} (${this.timeout}ms)`);
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private async handleApiError(response: Response, operation: string): Promise<Error> {
    try {
      const errorData: APIError = await response.json();
      const code = errorData.error?.code || 'UNKNOWN_ERROR';
      const message = errorData.error?.message || response.statusText;
      return new Error(`${operation} 失敗: [${code}] ${message} (HTTP ${response.status})`);
    } catch {
      return new Error(`${operation} 失敗: ${response.statusText} (HTTP ${response.status})`);
    }
  }
}
