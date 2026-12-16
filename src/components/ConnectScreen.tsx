import React, { useState } from 'react';
import { Connection, isScriptUrl } from '../data/tripApi';
import { Compass, RefreshCw } from 'lucide-react';

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#1f7766] outline-none';

interface ConnectScreenProps {
  invitedUrl: string; // 從邀請連結打開時，只需要再輸入邀請碼
  notice: string;
  onConnect: (connection: Connection) => Promise<void>;
}

export const ConnectScreen: React.FC<ConnectScreenProps> = ({ invitedUrl, notice, onConnect }) => {
  const [url, setUrl] = useState(invitedUrl);
  const [passcode, setPasscode] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState(notice);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isScriptUrl(url.trim())) {
      setError('腳本網址應該以 https://script.google.com/ 開頭、以 /exec 結尾');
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
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-5 text-slate-900">
      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-lg p-6 w-full max-w-md space-y-4">
        <div className="flex items-center space-x-3">
          <div className="w-11 h-11 rounded-full bg-[#1f7766] text-white flex items-center justify-center shrink-0">
            <Compass className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold">{invitedUrl ? '加入旅行' : '連接你的旅行'}</h1>
            <p className="text-sm text-slate-500">
              {invitedUrl ? '輸入旅伴給你的邀請碼' : '行程和記帳都存在你自己的 Google 試算表'}
            </p>
          </div>
        </div>

        {!invitedUrl && (
          <label className="block">
            <span className="block text-sm font-semibold text-slate-700 mb-1">腳本網址</span>
            <input
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/…/exec"
              className={INPUT_CLASS}
            />
          </label>
        )}

        <label className="block">
          <span className="block text-sm font-semibold text-slate-700 mb-1">{invitedUrl ? '邀請碼' : '通行碼或邀請碼'}</span>
          <input
            type="text"
            required
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            className={`${INPUT_CLASS} font-mono`}
          />
        </label>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={isBusy}
          className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-[#1f7766] hover:bg-[#175d50] text-white text-base font-bold transition cursor-pointer disabled:opacity-60"
        >
          {isBusy && <RefreshCw className="w-4 h-4 animate-spin" />}
          {isBusy ? '連接中…' : '開始使用'}
        </button>
      </form>
    </main>
  );
};
