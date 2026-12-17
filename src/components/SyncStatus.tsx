import React from 'react';
import { Button } from '@/components/ui/button';
import { RefreshCw } from 'lucide-react';

export const SyncStatus: React.FC<{ isLoading: boolean; onReload: () => void }> = ({ isLoading, onReload }) => (
  <div className="flex items-center justify-center gap-1.5 text-small text-muted-foreground">
    <span>{isLoading ? '正在更新…' : '資料來自 Google 試算表'}</span>
    <Button
      type="button"
      onClick={onReload}
      disabled={isLoading}
      variant="ghost"
      size="icon"
      title="重新載入試算表"
      aria-label="重新載入試算表"
    >
      <RefreshCw className={isLoading ? 'animate-spin' : ''} />
    </Button>
  </div>
);
