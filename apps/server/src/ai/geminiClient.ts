import { GoogleGenAI } from '@google/genai';
import { DEFAULT_GEMINI_MODEL } from '../config';

export interface GeminiClient {
  generateJson(prompt: string, schema: object): Promise<unknown>;
}

export interface GoogleGenAiClientOptions {
  readonly apiKey: string;
  readonly model?: string;
}

export class GoogleGenAiClient implements GeminiClient {
  private readonly ai: GoogleGenAI;
  private readonly model: string;

  constructor(options: GoogleGenAiClientOptions) {
    this.ai = new GoogleGenAI({ apiKey: options.apiKey });
    this.model = options.model?.trim() || DEFAULT_GEMINI_MODEL;
  }

  async generateJson(prompt: string, schema: object): Promise<unknown> {
    const response = await this.ai.models.generateContent({
      model: this.model,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: schema,
      },
    });

    const text = response.text;
    if (!text) {
      throw new Error('Gemini returned an empty response');
    }
    return JSON.parse(text);
  }
}

export function createGeminiClient(
  apiKey: string | null,
  model?: string,
): GeminiClient | null {
  if (!apiKey) return null;
  return new GoogleGenAiClient({ apiKey, model });
}
