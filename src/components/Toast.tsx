import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';

/** 畫面上方短暫出現的完成提示。回傳 [要放進畫面的元素, 顯示提示的函式]。 */
export function useToast(): [React.ReactNode, (message: string) => void] {
  const [toast, setToast] = useState({ message: '' });

  useEffect(() => {
    if (!toast.message) return;
    const timer = setTimeout(() => setToast({ message: '' }), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const element =
    toast.message &&
    createPortal(
      <div
        role="status"
        className="fixed top-[20px] left-1/2 -translate-x-1/2 z-[9999] px-4 py-2 rounded-full bg-invert text-on-invert border border-page font-body text-small font-medium flex items-center gap-2 animate-fade-in pointer-events-none whitespace-nowrap max-w-[90vw]"
      >
        <Check className="w-4 h-4 shrink-0" />
        <span className="truncate">{toast.message}</span>
      </div>,
      document.body
    );

  return [element, (message) => setToast({ message })];
}
