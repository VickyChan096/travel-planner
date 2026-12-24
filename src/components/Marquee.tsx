import React from 'react';

const COPIES = 4; // 一份字要比畫面寬，前後兩半一樣，移到一半時接回開頭看不出來

/** 很大、很淡、一直慢慢往左移的字，放在內容和頁尾之間當裝飾 */
export const Marquee: React.FC<{ text: string }> = ({ text }) => {
  if (!text) return null;
  const half = Array.from({ length: COPIES }, (_, i) => <span key={i}>{text}</span>);
  return (
    <div aria-hidden="true" className="marquee desktop:col-start-2 py-4">
      <div className="marquee-track">
        {half}
        {half.map((item, i) => React.cloneElement(item, { key: `b${i}` }))}
      </div>
    </div>
  );
};
