import React from 'react';

/** 樣式直接寫在頁面裡、還沒獨立成元件的標示。 */
export const Copied = () => (
  <span className="inline-block px-1.5 border border-line-strong text-small leading-[1.5] font-bold whitespace-nowrap">未抽成元件</span>
);

export const Section: React.FC<{ id: string; title: string; note?: string; children: React.ReactNode }> = ({ id, title, note, children }) => (
  <section id={id} className="mb-16 pt-5 border-t-[3px] border-line-strong scroll-mt-6">
    <h2 className="text-section font-black">{title}</h2>
    {note && <p className="mt-1 text-muted-foreground">{note}</p>}
    <div className="mt-6">{children}</div>
  </section>
);

interface DemoProps {
  name: string;
  note?: string;
  isCopied?: boolean;
  isWide?: boolean; // 元件比較大，說明放在上面
  children: React.ReactNode;
}

export const Demo: React.FC<DemoProps> = ({ name, note, isCopied, isWide, children }) => (
  <div className={`py-5 border-b border-line ${isWide ? '' : 'tablet:grid tablet:grid-cols-[240px_1fr] items-center gap-6'}`}>
    <div className={isWide ? 'mb-4' : 'mb-3 tablet:mb-0'}>
      <p className="flex flex-wrap items-center gap-2 font-bold">
        {name}
        {isCopied && <Copied />}
      </p>
      {note && <p className="text-small text-muted-foreground">{note}</p>}
    </div>
    <div className={`demo min-w-0 ${isWide ? '' : 'flex flex-wrap items-center gap-3'}`}>{children}</div>
  </div>
);
