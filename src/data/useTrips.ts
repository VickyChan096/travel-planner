import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  callScript,
  ChecklistEntry,
  ChecklistInput,
  Connection,
  DayTheme,
  DayThemeInput,
  Expense,
  ExpenseInput,
  FoundPlace,
  isCurrentFormat,
  outdatedError,
  Spot,
  SpotInput,
  Ticket,
  TicketInput,
  Trip,
  TripApiError,
  TripData,
  TripImport,
  TripInput,
  TripList,
} from './tripApi';
import { totalSpent } from './expenses';

const CONNECTION_KEY = 'trip_app_connection';
const STORE_KEY = 'trip_app_data';

/** 上次讀到的資料。開啟 App 時先顯示這份，再到背景更新。 */
interface Store {
  role: TripList['role'];
  scriptVersion?: number; // 舊版腳本不會回報
  trips: Trip[];
  tripId: string | null; // null 代表停在旅行清單
  details: Record<string, TripData>;
}

/** 可以在 App 裡新增、修改、刪除的分頁。 */
interface Tables {
  days: DayTheme;
  spots: Spot;
  tickets: Ticket;
  expenses: Expense;
  checklist: ChecklistEntry;
}
interface TableInputs {
  days: DayThemeInput;
  spots: SpotInput;
  tickets: TicketInput;
  expenses: ExpenseInput;
  checklist: ChecklistInput;
}
type TableName = keyof Tables;

const EMPTY_STORE: Store = { role: 'guest', trips: [], tripId: null, details: {} };

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null');
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('無法儲存在這台裝置上：', err); // 例如無痕模式，仍可正常使用
  }
}

function readStore(): Store {
  const store = read<Store>(STORE_KEY);
  if (!store) return EMPTY_STORE;
  return { ...store, details: Object.fromEntries(Object.entries(store.details).filter(([, data]) => isCurrentFormat(data))) };
}

const messageOf = (err: unknown) => (err instanceof Error ? err.message : '發生錯誤，請稍後再試');

export function useTrips() {
  const [connection, setConnection] = useState<Connection | null>(() => read(CONNECTION_KEY));
  const [store, setStore] = useState<Store>(() => (connection ? readStore() : EMPTY_STORE));
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const latestLoad = useRef(0);
  const writeCount = useRef(0);
  const [pendingDone, setPendingDone] = useState<Record<string, boolean>>({}); // 已勾選但還沒存進試算表
  const doneQueue = useRef(new Map<string, { tripId: string; done: boolean }>());
  const isSavingDone = useRef(false);

  useEffect(() => {
    if (connection) write(STORE_KEY, store);
  }, [connection, store]);

  // 還沒存完就關閉分頁時提醒
  const savingCount = Object.keys(pendingDone).length;
  useEffect(() => {
    if (!savingCount) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [savingCount]);

  const disconnect = useCallback((message = '') => {
    latestLoad.current++; // 忽略還在路上的回應
    doneQueue.current.clear();
    setPendingDone({});
    localStorage.removeItem(CONNECTION_KEY);
    localStorage.removeItem(STORE_KEY);
    setConnection(null);
    setStore(EMPTY_STORE);
    setIsLoading(false);
    setError(message);
  }, []);

  const load = useCallback(
    async (conn: Connection, tripId: string | null): Promise<void> => {
      const request = ++latestLoad.current;
      const writesBefore = writeCount.current;
      setIsLoading(true);
      setError('');
      try {
        const result = tripId
          ? await callScript<TripData>(conn, 'getTrip', { tripId })
          : await callScript<TripList>(conn, 'listTrips');
        if (request !== latestLoad.current) return;
        if ('trip' in result && !isCurrentFormat(result)) throw outdatedError();
        // 讀取途中有人存檔，這份資料可能是舊的，重讀一次
        if (writesBefore !== writeCount.current) return load(conn, tripId);
        setStore((prev) => {
          if (!('trip' in result)) return { ...prev, role: result.role, trips: result.trips, scriptVersion: result.version };
          const { trip } = result;
          // 內容沒變就沿用原本的物件，避免地圖重新定位
          if (JSON.stringify(prev.details[trip.id]) === JSON.stringify(result)) return prev;
          return {
            ...prev,
            trips: prev.trips.map((item) => (item.id === trip.id ? trip : item)),
            details: { ...prev.details, [trip.id]: result },
          };
        });
      } catch (err) {
        if (request !== latestLoad.current) return;
        const code = err instanceof TripApiError ? err.code : '';
        if (code === 'UNAUTHORIZED') {
          disconnect('通行碼或邀請碼已失效，請重新輸入');
        } else if (code === 'NOT_FOUND' && tripId) {
          setStore((prev) => {
            const { [tripId]: _removed, ...details } = prev.details;
            return { ...prev, tripId: null, trips: prev.trips.filter((trip) => trip.id !== tripId), details };
          });
          setError('這趟旅行已經不在試算表裡了');
        } else {
          setError(messageOf(err));
        }
      } finally {
        if (request === latestLoad.current) setIsLoading(false);
      }
    },
    [disconnect]
  );

  // 開啟 App 時在背景更新
  useEffect(() => {
    if (connection) load(connection, store.tripId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 停在清單時，在背景一趟一趟補讀還沒讀過的旅行，地球才標得出每個目的地
  useEffect(() => {
    if (!connection || store.role !== 'owner' || store.tripId) return;
    let isCancelled = false;
    const readMissing = async () => {
      for (const { id, archived } of store.trips) {
        if (archived || store.details[id]) continue;
        const writesBefore = writeCount.current;
        try {
          const result = await callScript<TripData>(connection, 'getTrip', { tripId: id });
          if (isCancelled) return;
          // 讀取途中有人存檔，這份可能是舊的，打開旅行時會再讀
          if (!isCurrentFormat(result) || writesBefore !== writeCount.current) continue;
          setStore((prev) => (prev.details[id] ? prev : { ...prev, details: { ...prev.details, [id]: result } }));
        } catch (err) {
          if (isCancelled) return;
          console.warn('無法在背景讀取旅行：', err); // 只是少一個標記，打開旅行時會顯示錯誤
        }
      }
    };
    readMissing();
    return () => {
      isCancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connection, store.role, store.trips, store.tripId]);

  const openTrip = (tripId: string | null) => {
    if (!connection) return;
    setStore((prev) => ({ ...prev, tripId }));
    load(connection, tripId);
  };

  /** 連線失敗時丟出錯誤，由輸入畫面顯示。 */
  const connect = async (next: Connection) => {
    const { role, trips, version } = await callScript<TripList>(next, 'listTrips');
    const tripId = role === 'guest' ? trips[0].id : null; // 旅伴只有一趟旅行，直接打開
    write(CONNECTION_KEY, next);
    setConnection(next);
    setStore({ role, trips, tripId, scriptVersion: version, details: {} });
    setError('');
    if (tripId) load(next, tripId);
  };

  const saveTrip = async (trip: TripInput, existing?: Trip) => {
    if (!connection) return;
    writeCount.current++;
    try {
      const saved = existing
        ? await callScript<Trip>(connection, 'updateTrip', { tripId: existing.id, version: existing.version, trip })
        : await callScript<Trip>(connection, 'addTrip', { trip });
      setStore((prev) => {
        const isListed = prev.trips.some((item) => item.id === saved.id);
        const data = prev.details[saved.id];
        return {
          ...prev,
          trips: isListed ? prev.trips.map((item) => (item.id === saved.id ? saved : item)) : [...prev.trips, saved],
          details: data ? { ...prev.details, [saved.id]: { ...data, trip: saved } } : prev.details,
        };
      });
    } catch (err) {
      if (err instanceof TripApiError && ['CONFLICT', 'NOT_FOUND'].includes(err.code)) load(connection, null);
      throw err;
    } finally {
      writeCount.current++;
    }
  };

  const deleteTrip = async ({ id }: Trip) => {
    if (!connection) return;
    writeCount.current++;
    try {
      await callScript(connection, 'deleteTrip', { tripId: id });
      setStore((prev) => {
        const { [id]: _removed, ...details } = prev.details;
        return { ...prev, trips: prev.trips.filter((trip) => trip.id !== id), details };
      });
    } catch (err) {
      if (err instanceof TripApiError && err.code === 'NOT_FOUND') load(connection, null);
      throw err;
    } finally {
      writeCount.current++;
    }
  };

  /** 套用整份行程檔。沒有 tripId 代表建立新的旅行，完成後直接打開。 */
  const importTrip = async (content: TripImport, tripId?: string) => {
    if (!connection) return;
    writeCount.current++;
    try {
      const data = await callScript<TripData>(connection, 'importTrip', { ...content, tripId });
      setStore((prev) => ({
        ...prev,
        tripId: data.trip.id,
        trips: tripId ? prev.trips.map((trip) => (trip.id === tripId ? data.trip : trip)) : [...prev.trips, data.trip],
        details: { ...prev.details, [data.trip.id]: data },
      }));
    } catch (err) {
      // 資料已變動，或斷線時不確定有沒有寫入，都把最新內容抓回來
      if (err instanceof TripApiError && ['CONFLICT', 'NOT_FOUND', 'OFFLINE'].includes(err.code)) load(connection, tripId || null);
      throw err;
    } finally {
      writeCount.current++;
    }
  };

  const changeItems = async <K extends TableName>(
    table: K,
    action: string,
    params: Record<string, unknown>,
    apply: (items: Tables[K][], result: Tables[K]) => Tables[K][],
    tripId = store.tripId
  ) => {
    if (!connection || !tripId) return;
    writeCount.current++;
    try {
      const result = await callScript<Tables[K]>(connection, action, { tripId, table, ...params });
      setStore((prev) => {
        const data = prev.details[tripId];
        if (!data) return prev;
        const next: TripData = { ...data, [table]: apply(data[table] as Tables[K][], result) };
        // 總花費平常由試算表計算，這裡先算好，就不用為了更新數字再讀一次
        if (table === 'expenses') next.trip = { ...data.trip, spent: totalSpent(next.expenses, data.trip.homeCurrency) };
        return {
          ...prev,
          trips: prev.trips.map((trip) => (trip.id === tripId ? next.trip : trip)),
          details: { ...prev.details, [tripId]: next },
        };
      });
    } catch (err) {
      // 資料已被別人改過或刪掉，把最新內容抓回來
      if (err instanceof TripApiError && ['CONFLICT', 'NOT_FOUND'].includes(err.code)) load(connection, tripId);
      throw err;
    } finally {
      writeCount.current++;
    }
  };

  const saveItem = <K extends TableName>(table: K, item: TableInputs[K], existing?: Tables[K]) =>
    existing
      ? changeItems(table, 'updateItem', { id: existing.id, version: existing.version, item }, (items, saved) =>
          items.map((other) => (other.id === saved.id ? saved : other))
        )
      : changeItems(table, 'addItem', { item }, (items, saved) => [...items.filter((other) => other.id !== saved.id), saved]);

  const deleteItem = <K extends TableName>(table: K, { id }: Tables[K]) =>
    changeItems(table, 'deleteItem', { id }, (items) => items.filter((other) => other.id !== id));

  /** 儲存前先查位置讓使用者確認。找不到時回傳 null */
  const locatePlace = async (text: string) =>
    connection ? callScript<FoundPlace | null>(connection, 'locatePlace', { text }) : null;

  /** 只送出改過的欄位，不帶版本碼，才不會和還在存檔的勾選衝突。 */
  const saveChecklistEntry = (item: ChecklistInput, existing?: ChecklistEntry) => {
    if (!existing) return saveItem('checklist', item);
    const changed = Object.fromEntries(
      Object.entries(item).filter(([key, value]) => value !== existing[key as keyof ChecklistInput])
    );
    return changeItems('checklist', 'updateItem', { id: existing.id, item: changed }, (items, saved) =>
      items.map((other) => (other.id === saved.id ? saved : other))
    );
  };

  /** 勾選會先顯示結果，再依序存檔：同時送出太多筆，試算表會忙不過來。 */
  const toggleDone = async ({ id, done }: ChecklistEntry) => {
    if (!store.tripId) return;
    doneQueue.current.set(id, { tripId: store.tripId, done: !done });
    setPendingDone((prev) => ({ ...prev, [id]: !done }));
    if (isSavingDone.current) return;
    isSavingDone.current = true;
    while (doneQueue.current.size) {
      const [nextId, next] = [...doneQueue.current][0];
      doneQueue.current.delete(nextId);
      try {
        // 只改「完成」欄，不帶版本碼，別人剛好在改名稱也不會互相影響
        await changeItems(
          'checklist',
          'updateItem',
          { id: nextId, item: { done: next.done } },
          (items, saved) => items.map((other) => (other.id === saved.id ? saved : other)),
          next.tripId
        );
      } catch (err) {
        setError(`有勾選沒有存到：${messageOf(err)}`);
      }
      // 存檔途中又改變主意時，保留最新的狀態
      if (!doneQueue.current.has(nextId)) {
        setPendingDone(({ [nextId]: _saved, ...rest }) => rest);
      }
    }
    isSavingDone.current = false;
  };

  const storedData = store.tripId ? store.details[store.tripId] : undefined;
  const data = useMemo(
    () =>
      storedData && {
        ...storedData,
        checklist: storedData.checklist.map((entry) =>
          entry.id in pendingDone ? { ...entry, done: pendingDone[entry.id] } : entry
        ),
      },
    [storedData, pendingDone]
  );

  return {
    connection,
    isOwner: store.role === 'owner',
    canSetPlace: (store.scriptVersion ?? 0) >= 7, // 舊版腳本沒有座標和代表色
    trips: store.trips,
    tripId: store.tripId,
    details: store.details, // 讀過的旅行
    data,
    savingCount,
    toggleDone,
    isLoading,
    error,
    connect,
    disconnect,
    openTrip,
    reload: () => connection && load(connection, store.tripId),
    saveTrip,
    deleteTrip,
    saveItem,
    locatePlace,
    saveChecklistEntry,
    deleteItem,
    importTrip,
  };
}
