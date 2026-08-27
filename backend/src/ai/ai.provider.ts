import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface LlmResponse { text: string; usage?: { promptTokens: number; completionTokens: number; totalTokens: number; }; }

export abstract class AiProvider {
  protected readonly logger = new Logger(this.constructor.name);
  protected apiKey: string;
  protected baseUrl: string;
  protected model: string;

  constructor(protected configService: ConfigService) {}

  abstract setCredentials(apiKey: string, config?: { baseUrl?: string; model?: string }): void;
  abstract chat(messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>, options?: Record<string, unknown>): Promise<LlmResponse>;
}

@Injectable()
export class OpenAiProvider extends AiProvider {
  private readonly defaultModel = 'gpt-4o';
  private readonly defaultBaseUrl = 'https://api.openai.com/v1';

  setCredentials(apiKey: string, config?: { baseUrl?: string; model?: string }): void {
    this.apiKey = apiKey;
    this.baseUrl = config?.baseUrl ?? this.defaultBaseUrl;
    this.model = config?.model ?? this.defaultModel;
  }

  async chat(messages: Array<{ role: string; content: string }>, options?: Record<string, unknown>): Promise<LlmResponse> {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({ model: this.model, messages, stream: false, ...(options || {}) }),
    });
    if (!response.ok) throw new Error(`OpenAI API error: ${response.status} ${await response.text()}`);
    const data = await response.json();
    return { text: data.choices?.[0]?.message?.content ?? '', usage: data.usage };
  }
}

@Injectable()
export class AnthropicProvider extends AiProvider {
  private readonly defaultModel = 'claude-3-5-sonnet-20241022';

  setCredentials(apiKey: string, config?: { baseUrl?: string; model?: string }): void {
    this.apiKey = apiKey;
    this.baseUrl = config?.baseUrl ?? 'https://api.anthropic.com';
    this.model = config?.model ?? this.defaultModel;
  }

  async chat(messages: Array<{ role: string; content: string }>, options?: Record<string, unknown>): Promise<LlmResponse> {
    const systemMsg = messages.find(m => m.role === 'system');
    const chatMessages = messages.filter(m => m.role !== 'system');
    const response = await fetch(`${this.baseUrl}/v1/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': this.apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: this.model, max_tokens: 4096, messages: chatMessages, system: systemMsg?.content, ...(options || {}) }),
    });
    if (!response.ok) throw new Error(`Anthropic API error: ${response.status} ${await response.text()}`);
    const data = await response.json();
    return { text: data.content?.[0]?.text ?? '', usage: { promptTokens: data.usage.input_tokens, completionTokens: data.usage.output_tokens, totalTokens: data.usage.input_tokens + data.usage.output_tokens } };
  }
}

@Injectable()
export class OllamaProvider extends AiProvider {
  private readonly defaultBaseUrl = 'http://localhost:11434';

  setCredentials(apiKey: string, config?: { baseUrl?: string; model?: string }): void {
    this.apiKey = apiKey;
    this.baseUrl = config?.baseUrl ?? this.defaultBaseUrl;
    this.model = config?.model ?? 'llama3';
  }

  async chat(messages: Array<{ role: string; content: string }>, options?: Record<string, unknown>): Promise<LlmResponse> {
    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: this.model, messages, stream: false, ...(options || {}) }),
    });
    if (!response.ok) throw new Error(`Ollama API error: ${response.status}`);
    const data = await response.json();
    return { text: data.message?.content ?? '' };
  }
}

export class AiProviderFactory {
  static create(provider: string, configService: ConfigService): AiProvider {
    switch (provider) {
      case 'anthropic': return new AnthropicProvider(configService);
      case 'ollama': return new OllamaProvider(configService);
      case 'azure':
      case 'openai':
      default: return new OpenAiProvider(configService);
    }
  }
}
