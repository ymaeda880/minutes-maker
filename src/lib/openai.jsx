import axios from 'axios';

class OpenaiClient {
  constructor() {
    // 最低限のサニタイズ（前後空白・改行・BOM除去）
    const raw = import.meta.env.VITE_APP_OPENAI_API_KEY ?? '';
    this.apiKey = String(raw)
      .replace(/^\uFEFF/, '')
      .trim()
      .replace(/\r?\n/g, '');
    this.baseUrl = 'https://api.openai.com/v1';
    this.defaultModel = 'gpt-3.5-turbo';
  }

  /**
   * Chat Completion
   * @param {Array} messages - OpenAI chat messages
   * @param {Object} opts - options
   * @param {string} opts.model - model name (default: this.defaultModel)
   * @param {number} opts.temperature - 0.0-2.0
   * @param {number} opts.max_tokens - response token cap
   */
  async completion(
    messages,
    { model, temperature = 0.2, max_tokens = 1200 } = {}
  ) {
    const usedModel = model || this.defaultModel;

    const requestData = {
      model: usedModel,
      messages,
      temperature,
      max_tokens,
    };

    const response = await axios.post(
      `${this.baseUrl}/chat/completions`,
      requestData,
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        validateStatus: () => true, // 失敗時の本文確認のため
      }
    );

    if (response.status !== 200) {
      const msg = response.data?.error?.message || `OpenAI ${response.status}`;
      throw new Error(msg);
    }
    return response.data.choices[0].message.content;
  }
}

// UI 用の候補（必要に応じて足してください）
export const availableModels = [
  { id: 'gpt-3.5-turbo', label: 'GPT-3.5 Turbo（速い・安価）' },
  { id: 'gpt-4o-mini', label: 'GPT-4o mini（高品質/低コスト）' },
  { id: 'gpt-4o', label: 'GPT-4o（高品質）' },
];

const openai = new OpenaiClient();
export default openai;
