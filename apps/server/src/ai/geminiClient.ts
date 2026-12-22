import { GoogleGenAI } from '@google/genai';
import { DEFAULT_GEMINI_MODEL } from '../config';

export interface GeminiClient {
  generateJson(prompt: string, schema: object): Promise<unknown>;
}

export interface GoogleGenAiClientOptions {
  readonly apiKey: string;
  readonly model?: string;
}

/**
 * Calls Gemini through the Interactions API with a JSON Schema response
 * format. Each call is stateless and `store: false`, so prompts that carry the
 * user's ingredient names are not retained as stored interactions.
 */
export class GoogleGenAiClient implements GeminiClient {
  private readonly ai: GoogleGenAI;
  private readonly model: string;

  constructor(options: GoogleGenAiClientOptions) {
    this.ai = new GoogleGenAI({ apiKey: options.apiKey });
    this.model = options.model?.trim() || DEFAULT_GEMINI_MODEL;
  }

  async generateJson(prompt: string, schema: object): Promise<unknown> {
    const interaction = await this.ai.interactions.create({
      model: this.model,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: schema as Record<string, unknown>,
      },
    });

    const text = interaction.output_text;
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
