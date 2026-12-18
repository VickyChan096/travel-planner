import React, { useEffect, useRef, useState } from 'react';
import { Connection, Invite, isScriptUrl } from '../data/tripApi';
import { Field } from './Modals';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Eye, EyeOff, RefreshCw } from 'lucide-react';

interface ConnectScreenProps {
  invite: Invite | null; // 從邀請連結打開
  canAutoConnect: boolean; // 這台裝置已經連著別的旅行時，先讓使用者確認
  notice: string;
  onCancel?: () => void; // 不加入，回到原本的旅行
  onConnect: (connection: Connection) => Promise<void>;
}

/** 開場面板的第一步：連接試算表，或輸入邀請碼。 */
export const ConnectScreen: React.FC<ConnectScreenProps> = ({ invite, canAutoConnect, notice, onCancel, onConnect }) => {
  const [url, setUrl] = useState(invite?.url || '');
  const [passcode, setPasscode] = useState(invite?.code || '');
  const [isCodeVisible, setIsCodeVisible] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState(notice);

  const submit = async () => {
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

  // 邀請連結已經帶著邀請碼時，直接加入
  const hasStarted = useRef(false);
  useEffect(() => {
    if (!invite?.code || !canAutoConnect || notice || hasStarted.current) return;
    hasStarted.current = true;
    submit();
  }, []);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="space-y-5"
    >
      <div className="start-connect-head">
        <h1 className="start-title">
          <span>Travel</span> <span>Planner</span>
        </h1>
        <p className="text-small tablet:text-body leading-normal text-balance">{
          !invite
            ? '行程和記帳都存在你自己的 Google 試算表'
            : onCancel
              ? '加入後，這台裝置會改為連接這趟旅行'
              : '輸入旅伴給你的邀請碼'
        }</p>
      </div>

      {!invite && (
        <Field label="網頁應用程式網址">
          <Input
            type="url"
            name="username"
            autoComplete="username" // 讓密碼管理員把網址當成帳號，和通行碼一起記住
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://script.google.com/macros/s/…/exec"
          />
        </Field>
      )}

      <div className="relative">
        <Field label={invite ? '邀請碼' : '通行碼或邀請碼'}>
          <Input
            type={invite || isCodeVisible ? 'text' : 'password'}
            name="password"
            autoComplete={invite ? 'off' : 'current-password'}
            autoCapitalize="characters"
            spellCheck={false}
            required
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            className="pr-11"
          />
        </Field>
        {!invite && (
          <Button
            type="button"
            onClick={() => setIsCodeVisible(!isCodeVisible)}
            variant="ghost"
            size="icon"
            className="absolute right-0 bottom-[3px] size-[38px] desktop:size-8" // 留出底線（聚焦時 3px 粗）的位置，不蓋到線
            title={isCodeVisible ? '隱藏' : '顯示'}
            aria-label={isCodeVisible ? '隱藏通行碼' : '顯示通行碼'}
          >
            {isCodeVisible ? <EyeOff /> : <Eye />}
          </Button>
        )}
      </div>

      {error && (
        <p role="alert" className="alert-text">
          {error}
        </p>
      )}

      <Button type="submit" disabled={isBusy} size="lg" className="w-full">
        {isBusy && <RefreshCw className="animate-spin" />}
        {isBusy ? '連接中…' : invite ? '加入旅行' : '開始使用'}
      </Button>
      {onCancel && (
        <Button type="button" disabled={isBusy} onClick={onCancel} variant="ghost" size="lg" className="w-full">
          回到原本的旅行
        </Button>
      )}
    </form>
  );
};
