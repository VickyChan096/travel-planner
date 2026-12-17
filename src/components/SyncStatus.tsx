import React from 'react';
import { RefreshCw } from 'lucide-react';

export const SyncStatus: React.FC<{ isLoading: boolean; onReload: () => void }> = ({ isLoading, onReload }) => (
  <div className="flex items-center justify-center gap-1.5 text-small text-muted-foreground">
    <span>{isLoading ? '正在更新…' : '資料來自 Google 試算表'}</span>
    <button
      type="button"
      onClick={onReload}
      disabled={isLoading}
      className="w-9 h-9 rounded-full flex items-center justify-center hover:text-ink hover:bg-subtle transition-colors cursor-pointer disabled:opacity-50 shrink-0"
      title="重新載入試算表"
      aria-label="重新載入試算表"
    >
      <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
    </button>
  </div>
);
