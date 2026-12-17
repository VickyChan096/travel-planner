import React, { useState } from 'react';
import { Connection, isScriptUrl } from '../data/tripApi';
import { Field, FIELD_CLASS } from './Modals';
import { RefreshCw } from 'lucide-react';

interface ConnectScreenProps {
  invitedUrl: string; // 從邀請連結打開時，只需要再輸入邀請碼
  notice: string;
  onConnect: (connection: Connection) => Promise<void>;
}

/** 開場面板的第一步：連接試算表，或輸入邀請碼。 */
export const ConnectScreen: React.FC<ConnectScreenProps> = ({ invitedUrl, notice, onConnect }) => {
  const [url, setUrl] = useState(invitedUrl);
  const [passcode, setPasscode] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState(notice);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isScriptUrl(url.trim())) {
      setError('網頁應用程式網址應該以 https://script.google.com/ 開頭、以 /exec 結尾');
      return;
    }
    setIsBusy(true);
    setError('');
    try {
      await onConnect({ url: url.trim(), passcode: passcode.trim() });
    } catch (err) {
      setError(err instanceof Error ? err.message : '連接失敗，請稍後再試');
      setIsBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <h1 className="font-display text-title font-black text-balance">{invitedUrl ? '加入旅行' : '下一站，去哪裡？'}</h1>
        <p className="mt-1 text-muted">{invitedUrl ? '輸入旅伴給你的邀請碼' : '行程和記帳都存在你自己的 Google 試算表'}</p>
      </div>

      {!invitedUrl && (
        <Field label="網頁應用程式網址">
          <input
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://script.google.com/macros/s/…/exec"
            className={FIELD_CLASS}
          />
        </Field>
      )}

      <Field label={invitedUrl ? '邀請碼' : '通行碼或邀請碼'}>
        <input
          type="text"
          required
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          className={FIELD_CLASS}
        />
      </Field>

      {error && (
        <p role="alert" className="alert-text">
          {error}
        </p>
      )}

      <button type="submit" disabled={isBusy} className="btn btn-primary w-full">
        {isBusy && <RefreshCw className="w-4 h-4 animate-spin" />}
        {isBusy ? '連接中…' : '開始使用'}
      </button>
    </form>
  );
};
