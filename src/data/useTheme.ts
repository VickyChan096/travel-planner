import { useEffect, useState } from 'react';

export type Theme = 'day' | 'night';

const THEME_KEY = 'trip_app_theme';

const themeNow = (): Theme => {
  const hour = new Date().getHours();
  return hour >= 6 && hour < 18 ? 'day' : 'night';
};

function readChoice(): Theme | null {
  try {
    const saved = sessionStorage.getItem(THEME_KEY);
    if (saved === 'day' || saved === 'night') return saved;
  } catch {}
  return null;
}

/** 地球的白天或夜晚。預設依照裝置時間，手動切換只維持到關閉分頁。 */
export function useTheme() {
  const [choice, setChoice] = useState(readChoice);
  const [clock, setClock] = useState(themeNow);
  const theme = choice ?? clock;

  useEffect(() => {
    const timer = setInterval(() => setClock(themeNow()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const toggle = () => {
    const next = theme === 'day' ? 'night' : 'day';
    setChoice(next);
    try {
      sessionStorage.setItem(THEME_KEY, next);
    } catch {}
  };

  return { theme, toggle };
}
