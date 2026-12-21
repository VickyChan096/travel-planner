import React from 'react';

/** 區塊標題的字。放在按鈕裡時用 as="span" */
export const SectionTitle: React.FC<{ as?: 'h3' | 'span'; children: React.ReactNode }> = ({ as: Tag = 'h3', children }) => (
  <Tag className="min-w-0 font-display text-section font-black break-words">{children}</Tag>
);

interface SectionHeadingProps {
  title: React.ReactNode;
  action?: React.ReactNode; // 最右邊的按鈕或選單
  isActionNear?: boolean; // 按鈕改成緊跟在標題後面，給圖示按鈕用
  hasLine?: boolean; // 上面的粗線
  className?: string;
}

/** 頁面裡每個區塊的標題，例如行程清單、行程細節、分帳結算 */
export const SectionHeading: React.FC<SectionHeadingProps> = ({ title, action, isActionNear, hasLine, className = '' }) => (
  <div className={`flex items-center ${isActionNear ? 'gap-1' : 'justify-between gap-3'} ${hasLine ? 'scroll-line pt-5 border-t-[3px] border-line-strong' : ''} ${className}`}>
    <SectionTitle>{title}</SectionTitle>
    {action}
  </div>
);
