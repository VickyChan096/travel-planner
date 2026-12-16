import React, { useMemo, useRef, useState } from 'react';
import { TripData, TripImport } from '../data/tripApi';
import { ChangeLine, diffTrip, exportTemplate, exportTrip, ParsedFile, parseTripFile, withRemovals } from '../data/tripFile';
import { FIELD_CLASS, Modal, useSubmit } from './Modals';
import { Check, Copy, Download, FolderOpen, RefreshCw } from 'lucide-react';

interface TripFileModalProps {
  data?: TripData; // 沒有代表用檔案建立新的旅行
  canEditTrip: boolean;
  onClose: () => void;
  onImport: (content: TripImport) => Promise<void>;
}

const SECONDARY_BUTTON =
  'flex-1 px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap';
const PRIMARY_BUTTON =
  'px-5 py-2.5 rounded-lg bg-[#1f7766] hover:bg-[#175d50] text-white text-sm font-bold transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5';

const ChangeList: React.FC<{ label: string; tone: string; lines: ChangeLine[] }> = ({ label, tone, lines }) =>
  lines.length > 0 ? (
    <section>
      <h4 className={`text-sm font-bold mb-1.5 ${tone}`}>
        {label} {lines.length} 項
      </h4>
      <ul className="max-h-56 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
        {lines.map(({ title, details }, index) => (
          <li key={index} className="px-3 py-2 text-sm break-words">
            <span className="font-medium text-slate-800">{title}</span>
            {details.map((detail) => (
              <span key={detail} className="block text-slate-500">
                {detail}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </section>
  ) : null;

const TripFileModal: React.FC<TripFileModalProps> = ({ data, canEditTrip, onClose, onImport }) => {
  const { isBusy, error: saveError, submit } = useSubmit();
  const [isCopied, setIsCopied] = useState(false);
  const [text, setText] = useState('');
  const [readError, setReadError] = useState('');
  const [file, setFile] = useState<ParsedFile | null>(null); // 有值代表正在確認差異
  const [shouldRemove, setShouldRemove] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // 存檔時若發現資料剛被別人改過，data 會更新，差異也跟著重新計算
  const { diff, diffError } = useMemo(() => {
    try {
      return { diff: file && diffTrip(file, data, canEditTrip), diffError: '' };
    } catch (err) {
      // 例如檔案裡的地點剛被別人刪除：回到貼上內容的步驟並說明原因
      const reason = err instanceof Error ? err.message : '無法比對差異';
      return { diff: null, diffError: `行程剛被更新，和這份內容對不上，還沒有套用：\n${reason}` };
    }
  }, [file, data, canEditTrip]);
  const inputError = readError || diffError;

  const getContent = () => (data ? exportTrip(data) : exportTemplate());

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(getContent());
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2500);
    } catch {
      setReadError('瀏覽器不允許複製，請改用下載檔案');
    }
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([getContent()], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(data?.trip.name || '新的旅行').replace(/[\\/:*?"<>|]/g, ' ')}.yaml`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const check = (content: string) => {
    try {
      const parsed = parseTripFile(content);
      diffTrip(parsed, data, canEditTrip); // 先確認內容完整，有問題就留在這一步
      if (!data && !parsed.trip.name) throw new Error('「旅行」裡要有名稱');
      setReadError('');
      setShouldRemove(false);
      setFile(parsed);
    } catch (err) {
      setReadError(err instanceof Error ? err.message : '無法讀取這份內容');
    }
  };

  if (diff && file) {
    const hasChanges = diff.added.length + diff.updated.length > 0;
    return (
      <Modal title="確認要套用的修改" maxWidth="max-w-lg" isBusy={isBusy} onClose={onClose}>
        <div className="space-y-4">
          {!hasChanges && !diff.removed.length && <p className="text-sm text-slate-600">內容和目前的行程相同，沒有需要套用的修改。</p>}
          <ChangeList label="新增" tone="text-[#1f7766]" lines={diff.added} />
          <ChangeList label="修改" tone="text-blue-700" lines={diff.updated} />
          <ChangeList label="檔案裡沒有的" tone="text-red-600" lines={diff.removed} />
          {diff.removed.length > 0 && (
            <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={shouldRemove}
                onChange={(e) => setShouldRemove(e.target.checked)}
                className="w-5 h-5 accent-red-600 shrink-0"
              />
              <span>
                <span className="font-semibold">從行程刪除這 {diff.removed.length} 項</span>
                <span className="block text-slate-500">不勾選就會保留。AI 有時會漏掉內容，請先看過再勾。</span>
              </span>
            </label>
          )}
          {file.ignored.length > 0 && (
            <p className="text-sm text-amber-700">看不懂這些欄位，不會套用：{file.ignored.join('、')}</p>
          )}
          {saveError && (
            <p role="alert" className="text-sm text-red-600">
              {saveError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setFile(null)}
              className="px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer disabled:opacity-50"
            >
              返回
            </button>
            <button
              type="button"
              disabled={isBusy || (!hasChanges && !shouldRemove)}
              onClick={() => submit(() => onImport(shouldRemove ? withRemovals(diff) : diff.content))}
              className={PRIMARY_BUTTON}
            >
              {isBusy && <RefreshCw className="w-4 h-4 animate-spin" />}
              {isBusy ? '套用中…' : data ? '套用修改' : '建立旅行'}
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={data ? '用 AI 或檔案調整行程' : '用 AI 或檔案新增旅行'} maxWidth="max-w-lg" isBusy={false} onClose={onClose}>
      <div className="space-y-5">
        <section className="space-y-2.5">
          <h4 className="text-sm font-bold text-slate-900">1. {data ? '取得目前的行程' : '取得空白範本'}</h4>
          <p className="text-sm text-slate-500">
            貼給 Gemini、ChatGPT 等 AI，再說你想怎麼{data ? '改' : '玩'}。也可以下載後自己編輯。
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={copy} className={SECONDARY_BUTTON}>
              {isCopied ? <Check className="w-4 h-4 text-[#1f7766]" /> : <Copy className="w-4 h-4" />}
              {isCopied ? '已複製' : '複製內容'}
            </button>
            <button type="button" onClick={download} className={SECONDARY_BUTTON}>
              <Download className="w-4 h-4" />
              下載檔案
            </button>
          </div>
          {data && (
            <p className="text-sm text-slate-500">
              只包含行程和交通票券，不含記帳和清單。說明裡的訂位號碼、姓名會一起給 AI，不想提供請先刪掉。
            </p>
          )}
        </section>

        <form
          className="space-y-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            check(text);
          }}
        >
          <h4 className="text-sm font-bold text-slate-900">2. 貼回改好的內容</h4>
          <textarea
            aria-label="改好的內容"
            rows={6}
            placeholder="貼上 AI 的回覆，或選擇檔案"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className={`${FIELD_CLASS} font-mono`}
          />
          {inputError && (
            <p role="alert" className="text-sm text-red-600 whitespace-pre-line">
              {inputError}
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => fileInput.current?.click()} className={SECONDARY_BUTTON}>
              <FolderOpen className="w-4 h-4" />
              選擇檔案
            </button>
            <button type="submit" disabled={!text.trim()} className={`${PRIMARY_BUTTON} flex-1`}>
              檢查修改
            </button>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept=".yaml,.yml,.txt,.json,.md"
            className="hidden"
            onChange={async (e) => {
              const picked = e.target.files?.[0];
              e.target.value = ''; // 改完同一個檔案後可以再選一次
              if (!picked) return;
              const content = await picked.text();
              setText(content);
              check(content);
            }}
          />
          <p className="text-sm text-slate-500">存檔前會先列出差異讓你確認。</p>
        </form>
      </div>
    </Modal>
  );
};

export default TripFileModal;
