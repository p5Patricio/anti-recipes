import { beforeEach, describe, expect, it, vi } from 'vitest';

const create = vi.fn();

vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn().mockImplementation(() => ({
    interactions: { create },
  })),
}));

const { GoogleGenAiClient } = await import('../src/ai/geminiClient');

const schema = { type: 'object', properties: { kcal: { type: 'number' } } };

describe('GoogleGenAiClient', () => {
  beforeEach(() => {
    create.mockReset();
  });

  it('calls the Interactions API statelessly with gemini-helium and a JSON schema', async () => {
    create.mockResolvedValue({ output_text: '{"kcal":120}' });
    const client = new GoogleGenAiClient({ apiKey: 'test-key' });

    const result = await client.generateJson('prompt text', schema);

    expect(result).toEqual({ kcal: 120 });
    expect(create).toHaveBeenCalledWith({
      model: 'gemini-helium',
      input: 'prompt text',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
    });
  });

  it('uses the configured model when one is given', async () => {
    create.mockResolvedValue({ output_text: '{}' });
    const client = new GoogleGenAiClient({ apiKey: 'k', model: 'gemini-3.8-flash' });

    await client.generateJson('p', schema);

    expect(create.mock.calls[0][0].model).toBe('gemini-3.8-flash');
  });

  it('throws on an empty response', async () => {
    create.mockResolvedValue({ output_text: '' });
    const client = new GoogleGenAiClient({ apiKey: 'k' });

    await expect(client.generateJson('p', schema)).rejects.toThrow(
      'Gemini returned an empty response',
    );
  });
});
