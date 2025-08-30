import { useState, useRef } from 'react';
import openai, { availableModels } from './lib/openai';
import Markdown from 'react-markdown';

const prompt = `
あなたは20年以上のキャリアがある議事録作成の専門家です。
（１）以下に与えられた文字起こしテキストをもとに、正式な議事録を作成してください。
（２）議事録を作成した後に，会話部分も含めて逐語的な記録（発言をそのまま書き起こした形）にまとめ直してください．
つまり，逐語記録も作成してください．

【議事録の要件】
- 会議の「目的」「出席者」「議題」「議論の内容」「結論」「今後のアクション」を整理してください。
- 発言の細かい口語表現は削除し、要点だけを簡潔にまとめてください。
- 出力は日本語で、見出し付きの箇条書き形式にしてください。
- Markodwn形式で，見栄えよく，専門家が書いた議事録に見えるように出力してください

【逐語記録の要件】
- 発言者ごとの会話を発言者がわかるように見やすくまとめてください．
- 文字起こしされたテキストをそのまま使用してください．
- Markodwn形式で，見栄えよく，専門家が書いた【逐語記録に見えるように出力してください
`;

const TEXT_FILE_REGEX =
  /\.(txt|md|markdown|csv|tsv|json|log|srt|vtt|yml|yaml|rtf)$/i;

function App() {
  const [content, setContent] = useState('');
  const [extraPrompt, setExtraPrompt] = useState('');
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // 追加：モデル＆温度
  const [model, setModel] = useState('gpt-3.5-turbo');
  const [temperature, setTemperature] = useState(0.2);

  // コピー UI
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef(null);

  // ドロップゾーン UI
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);

  const minuteMake = async () => {
    if (!content.trim()) {
      setError('テキストを入力してください。');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const base = prompt.trim();
      const extra = extraPrompt.trim();
      const combinedPrompt =
        base + (extra ? `\n\n【追加指示】\n${extra}\n` : '') + '\n' + content;

      const messages = [{ role: 'user', content: combinedPrompt }];
      const output = await openai.completion(messages, {
        model,
        temperature,
        max_tokens: 1200,
      });
      setResult(output ?? '');
    } catch (e) {
      const detail = e?.message || 'unknown error';
      setError(`生成に失敗しました。${detail}`);
      console.error('[minuteMake] failed:', e);
    } finally {
      setLoading(false);
    }
  };

  const copyResult = async () => {
    if (!result) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(result);
      } else {
        const ta = document.createElement('textarea');
        ta.value = result;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1500);
    } catch (err) {
      console.error('[copyResult] failed:', err);
      setError('コピーに失敗しました。ブラウザの権限設定をご確認ください。');
    }
  };

  // --- ファイル取り込み関連 ---
  const handleFile = async (file) => {
    if (!file) return;
    const isTextLike =
      file.type.startsWith('text') || TEXT_FILE_REGEX.test(file.name);

    if (!isTextLike) {
      setError(
        'テキストファイル（.txt, .md, .csv, .tsv, .json など）のみ対応しています。'
      );
      return;
    }

    try {
      setError('');
      const text = await file.text();
      const cleaned = text.replace(/^\uFEFF/, ''); // 先頭BOM除去
      // 置換で反映（必要なら append に変更可）
      setContent(cleaned);
    } catch (e) {
      console.error('[handleFile] read failed:', e);
      setError('ファイルの読み込みに失敗しました。');
    }
  };

  const onDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const files = e.dataTransfer?.files;
    if (!files || files.length === 0) return;
    await handleFile(files[0]); // 先頭のみ取り込み
  };

  const onDragOver = (e) => {
    e.preventDefault(); // これがないと drop が発火しません
    e.dataTransfer.dropEffect = 'copy';
    setIsDragging(true);
  };

  const onDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const onFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (file) await handleFile(file);
    // 同じファイルを再選択できるように値をリセット
    e.target.value = '';
  };

  return (
    <div className="min-h-screen bg-blue-100 flex flex-col items-center justify-center">
      <header className="flex w-full max-w-5xl justify-between items-center py-4 px-6">
        <h1 className="text-2xl font-bold text-blue-900">AI Minutes Maker</h1>
        {/* 右上にコントロール */}
        <div className="flex items-center gap-3">
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="rounded border px-2 py-1"
            title="モデル選択"
          >
            {availableModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          <label className="text-sm text-blue-900">
            temp:
            <input
              type="range"
              min="0"
              max="2"
              step="0.1"
              value={temperature}
              onChange={(e) => setTemperature(parseFloat(e.target.value))}
              className="ml-2 align-middle"
              title="出力の多様性（0=堅い / 2=自由）"
            />
            <span className="ml-1">{temperature.toFixed(1)}</span>
          </label>
        </div>
      </header>

      <main className="flex w-full max-w-5xl bg-white rounded-lg shadow-xl overflow-hidden h-[70vh]">
        {/* 左ペイン: 入力（ドロップゾーン対応） */}
        <div
          className={`flex flex-col w-1/2 h-full bg-gray-900 relative ${
            isDragging
              ? 'ring-2 ring-indigo-400 ring-offset-2 ring-offset-gray-900'
              : ''
          }`}
          onDrop={onDrop}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
        >
          {/* ドロップガイドオーバーレイ */}
          {isDragging && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="border-2 border-dashed border-indigo-300 rounded-xl px-6 py-4 bg-black/30 text-indigo-100 text-sm">
                ここに<strong className="px-1">テキストファイル</strong>
                をドロップ
              </div>
            </div>
          )}

          {/* 文字起こしテキスト */}
          <div className="flex-1 p-4">
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="ここに文字起こしテキストを貼り付けるか、テキストファイルをドロップしてください…"
              className="h-full w-full bg-transparent text-white resize-none outline-none leading-relaxed"
            />
          </div>

          {/* ファイル選択（フォールバック） */}
          <div className="px-4 pb-2 flex items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.markdown,.csv,.tsv,.json,.log,.srt,.vtt,.yml,.yaml,.rtf,text/plain"
              className="hidden"
              onChange={onFileSelect}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-xs bg-gray-800 hover:bg-gray-700 text-gray-100 px-3 py-1.5 rounded-md border border-gray-700"
              title="テキストファイルを選択して読み込む"
            >
              ファイルを選択して読み込む
            </button>
            <span className="text-[11px] text-gray-400">
              ※ドロップまたは選択で読み込むと左のテキストは
              <strong>置き換え</strong>られます
            </span>
          </div>

          {/* ★追加プロンプト（任意） */}
          <div className="px-4 pb-2">
            <label className="block text-xs text-gray-300 mb-1">
              追加プロンプト（任意）
            </label>
            <textarea
              value={extraPrompt}
              onChange={(e) => setExtraPrompt(e.target.value)}
              placeholder="例：体裁はH2/H3見出しで、最後に次回アジェンダも出力して など"
              className="w-full h-24 bg-gray-800 text-gray-100 rounded-md p-2 resize-y outline-none border border-gray-700"
            />
            <p className="text-[11px] text-gray-400 mt-1">
              ※ここに書いた指示は元のプロンプトの末尾に「【追加指示】」として連結されます。
            </p>
          </div>

          <div className="p-4 flex items-center gap-3">
            <button
              onClick={minuteMake}
              disabled={loading}
              className="bg-indigo-600 hover:bg-indigo-700 text-white py-2 px-4 rounded-md focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? '生成中…' : '議事録を作成する'}
            </button>
            {error && <span className="text-sm text-red-300">{error}</span>}
          </div>
        </div>

        {/* 右ペイン: 出力 */}
        <div className="flex flex-col w-1/2 h-full">
          {/* 上部バー：コピー */}
          <div className="flex items-center justify-end p-3 border-b">
            <button
              onClick={copyResult}
              disabled={!result}
              title="出力（Markdown）をコピー"
              className="text-sm bg-gray-100 hover:bg-gray-200 text-gray-800 px-3 py-1.5 rounded-md border disabled:opacity-50 disabled:cursor-not-allowed"
              aria-label="コピー"
            >
              {copied ? '✔ コピーしました' : 'コピー'}
            </button>
          </div>

          <div className="p-4 overflow-y-auto w-full prose prose-sm max-w-none">
            {result ? (
              <Markdown>{result}</Markdown>
            ) : (
              <span className="text-gray-400">
                ここに議事録が表示されます。
              </span>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
