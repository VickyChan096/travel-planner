import { useEffect, useState } from 'react';

export type Theme = 'day' | 'night';
export type ThemeChoice = 'auto' | Theme;

const THEME_KEY = 'trip_app_theme';

const themeNow = (): Theme => {
  const hour = new Date().getHours();
  return hour >= 6 && hour < 18 ? 'day' : 'night';
};

function readChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'day' || saved === 'night') return saved;
  } catch {}
  return 'auto';
}

/** 白天或夜晚。預設依照裝置時間，也可以手動指定。 */
export function useTheme() {
  const [choice, setChoice] = useState(readChoice);
  const [clock, setClock] = useState(themeNow);

  useEffect(() => {
    const timer = setInterval(() => setClock(themeNow()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const choose = (next: ThemeChoice) => {
    setChoice(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {}
  };

  return { theme: choice === 'auto' ? clock : choice, choice, choose };
}
