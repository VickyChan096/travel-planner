// 匯率來源：https://www.exchangerate-api.com（免金鑰，每天更新一次，使用時須標示來源）
const CACHE_KEY = 'trip_app_rates';
const CACHE_MS = 6 * 60 * 60 * 1000;

interface CachedRates {
  savedAt: number;
  rates: Record<string, number>;
}

/** 1 單位的 from 等於多少 to；查不到時回傳 null，由使用者自己填。 */
export async function fetchRate(from: string, to: string): Promise<number | null> {
  if (from === to) return 1;
  let cache: Record<string, CachedRates> = {};
  try {
    cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
  } catch {
    // 暫存壞掉就重新查詢
  }

  let rates = cache[from]?.rates;
  if (!rates || Date.now() - cache[from].savedAt > CACHE_MS) {
    try {
      const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`);
      const body = await res.json();
      if (body.rates) {
        rates = body.rates;
        localStorage.setItem(CACHE_KEY, JSON.stringify({ ...cache, [from]: { savedAt: Date.now(), rates } }));
      }
    } catch (err) {
      console.warn('查詢匯率失敗：', err); // 有舊匯率就先用舊的
    }
  }
  const rate = rates?.[to];
  return typeof rate === 'number' && rate > 0 ? Number(rate.toPrecision(5)) : null;
}
