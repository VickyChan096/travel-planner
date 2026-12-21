import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { destinationOf } from './data/destination';
import { tripColor } from './data/tripColor';
import { isSameCode, readInvite, TripData } from './data/tripApi';
import { useTrips } from './data/useTrips';
import { ChecklistView } from './components/ChecklistView';
import { ConnectScreen } from './components/ConnectScreen';
import { ExpenseTracker } from './components/ExpenseTracker';
import { Header } from './components/Header';
import { TripRail } from './components/TripRail';
import './components/trip-desk.css';
import { buildDays } from './data/tripView';
import { ItineraryView } from './components/ItineraryView';
import { LeaveModal, TripFormModal } from './components/Modals';
import { StartScreen } from './components/StartScreen';
import { TripListScreen } from './components/TripListScreen';
import { NavigationTab } from './types';
import { Button } from '@/components/ui/button';
import { ArrowUp, ExternalLink, Map, RefreshCw } from 'lucide-react';


export default function App() {
  const app = useTrips();
  const { connection, data } = app;
  const [invite, setInvite] = useState(readInvite);
  const [isLeaving, setIsLeaving] = useState(false);
  const title = data?.trip.name;

  useEffect(() => {
    document.title = title || '旅行規劃';
  }, [title]);

  // 同一份試算表的主人本來就看得到全部旅行；旅伴換了邀請碼，代表要加入另一趟
  const isNewInvite =
    !!invite &&
    (invite.url !== connection?.url || (!app.isOwner && !!invite.code && !isSameCode(invite.code, connection.passcode)));
  const needsConnection = !connection || isNewInvite;

  const closeInvite = () => {
    history.replaceState(null, '', location.pathname); // 邀請碼不要留在網址列
    setInvite(null);
  };
  useEffect(() => {
    if (invite && !needsConnection) closeInvite();
  }, [invite, needsConnection]);

  const tripId = needsConnection ? null : app.tripId;

  // 已經抵達的旅行。重新打開 App 時直接進行程，不重播飛行動畫
  const [arrivedId, setArrivedId] = useState(tripId);
  const [isFadingOut, setIsFadingOut] = useState(false);
  useEffect(() => {
    if (!tripId) setArrivedId(null);
  }, [tripId]);
  const hasArrived = Boolean(tripId) && arrivedId === tripId;

  const arrive = () => {
    setArrivedId(tripId);
    setIsFadingOut(true);
  };

  // 有座標的旅行標在地球上；出發後只留這一趟
  const pins = useMemo(
    () =>
      app.trips.flatMap((trip) => {
        if (trip.archived || needsConnection || (tripId && tripId !== trip.id)) return [];
        const { point, isKnown } = destinationOf(trip, app.details[trip.id]?.spots);
        return isKnown ? [{ id: trip.id, point, label: trip.destination || trip.name, color: tripColor(trip) }] : [];
      }),
    [app.trips, app.details, tripId, needsConnection]
  );
  const destination = useMemo(() => (tripId && data ? destinationOf(data.trip, data.spots) : null), [tripId, data]);

  // 旅伴離開後要重新打開邀請連結才回得來，所以先確認
  const leave = () => (app.isOwner ? app.openTrip(null) : setIsLeaving(true));

  const loadError = app.error && (
    <div className="space-y-5">
      <p role="alert" className="alert-text">{app.error}</p>
      <div className="flex gap-2">
        <Button type="button" onClick={app.reload}>
          再試一次
        </Button>
        <Button type="button" onClick={leave} variant="ghost">
          {app.isOwner ? '所有旅行' : '離開'}
        </Button>
      </div>
    </div>
  );

  let panel: React.ReactNode = null;
  if (!connection || needsConnection) {
    panel = (
      <ConnectScreen
        key={app.error}
        invite={invite}
        canAutoConnect={!connection}
        onCancel={connection ? closeInvite : undefined}
        notice={app.error}
        onConnect={async (next) => {
          await app.connect(next);
          closeInvite();
        }}
      />
    );
  } else if (tripId && !data && app.error) {
    panel = loadError;
  } else if (app.isOwner) {
    // 起飛後仍保留清單，讓面板淡出時不會突然變空
    panel = (
      <TripListScreen
        trips={app.trips}
        scriptUrl={connection.url}
        canSetPlace={app.canSetPlace}
        isLoading={app.isLoading}
        error={app.error}
        onOpen={app.openTrip}
        onReload={app.reload}
        onSave={app.saveTrip}
        onDelete={app.deleteTrip}
        onImport={app.importTrip}
        onDisconnect={() => app.disconnect()}
      />
    );
  }

  return (
    <>
      {hasArrived &&
        (data ? (
          <TripScreen key={data.trip.id} data={data} app={app} onLeave={leave} isLanding={isFadingOut} />
        ) : (
          <main className="min-h-screen bg-page font-body text-body flex flex-col items-center justify-center gap-4 p-5 text-ink">
            {loadError || (
              <>
                <RefreshCw className="w-6 h-6 animate-spin text-ink" />
                <p>正在讀取行程…</p>
              </>
            )}
          </main>
        ))}

      {(!hasArrived || isFadingOut) && (
        <StartScreen
          isPanelOpen={!tripId || (!data && Boolean(app.error))}
          pins={pins}
          destination={destination}
          message={
            !data || !destination
              ? '正在讀取行程…'
              : destination.isKnown
                ? `前往${data.trip.destination || data.trip.name}`
                : '還沒有地點，先到台灣'
          }
          isFadingOut={hasArrived}
          onArrive={arrive}
          onLeft={() => setIsFadingOut(false)}
        >
          {panel}
        </StartScreen>
      )}

      {isLeaving && (
        <LeaveModal
          onClose={() => setIsLeaving(false)}
          onLeave={() => {
            setIsLeaving(false);
            app.disconnect();
          }}
        />
      )}
    </>
  );
}

interface TripScreenProps {
  data: TripData;
  app: ReturnType<typeof useTrips>;
  onLeave: () => void;
  isLanding: boolean; // 從開場畫面飛進來的
}

const ENTER_MS = 2000; // 進場動畫全部播完的時間（含延遲），要比 trip-desk.css 的動畫久
const CONTENT_WAIT = 350; // 線條開始後多久，標題和左欄內容才進場

const TripScreen: React.FC<TripScreenProps> = ({ data, app, onLeave, isLanding }) => {
  const [currentTab, setCurrentTab] = useState<NavigationTab>('itinerary');
  // 剛進入行程頁時，先長出兩條框架線，標題和左欄內容再進場；開場地圖縮小到一半、露出後面的頁面才開始
  const [isEntering, setIsEntering] = useState(true);
  const [lineDelay] = useState(isLanding ? 450 : 100);
  const [contentAt] = useState(() => performance.now() + lineDelay + CONTENT_WAIT);
  useEffect(() => {
    const timer = setTimeout(() => setIsEntering(false), ENTER_MS);
    return () => clearTimeout(timer);
  }, []);
  const [dayKey, setDayKey] = useState<string | null>(null);
  const [isEditingTrip, setIsEditingTrip] = useState(false);
  const days = useMemo(() => buildDays(data), [data]);
  const activeDayKey = days.some((day) => day.key === dayKey) ? dayKey! : days[0].key;
  const color = tripColor(data.trip);

  // 桌機版左欄切天數：回到行程分頁
  const selectDay = (key: string) => {
    setDayKey(key);
    setCurrentTab('itinerary');
  };
  const links = data.links.filter((link) => /^https?:\/\//i.test(link.url));

  // 底部留白讓右下角的浮動按鈕不會蓋住內容。有頁尾連結時可以少留，記帳的編輯和刪除在最右邊，要多留一點
  const bottomSpace = links.length === 0 ? 'pb-36' : `pb-16 ${currentTab === 'expenses' ? 'desktop:pb-20' : 'desktop:pb-8'}`;

  return (
    <div
      className={`trip-desk ${isEntering ? `is-entering ${isLanding ? '' : 'is-fresh'}` : ''} min-h-screen bg-page flex flex-col desktop:grid desktop:grid-cols-[292px_minmax(0,1fr)] desktop:items-start font-body text-ink selection:bg-invert selection:text-on-invert`}
      style={{ '--line-delay': `${lineDelay}ms`, '--content-delay': `${lineDelay + CONTENT_WAIT}ms`, ...(color && { '--trip': color, '--trip-fill': color }) } as React.CSSProperties}
    >
      <Header currentTab={currentTab} onSelectTab={setCurrentTab} data={data} isOwner={app.isOwner} onLeave={onLeave} />
      <TripRail
        data={data}
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        days={days}
        activeDayKey={activeDayKey}
        onSelectDay={selectDay}
        isOwner={app.isOwner}
        onLeave={onLeave}
        onEdit={() => setIsEditingTrip(true)}
      />

      <main className={`flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 desktop:px-10 desktop:mx-0 desktop:max-w-none pt-6 sm:pt-8 desktop:pt-4 ${bottomSpace}`}>
        {app.error && (
          <p role="alert" className="alert-text mb-6">
            {app.error}。目前顯示的是上次讀到的資料。
          </p>
        )}

        {currentTab === 'itinerary' && (
          <ItineraryView
            data={data}
            isLoading={app.isLoading}
            onReload={app.reload}
            onSaveSpot={(item, existing) => app.saveItem('spots', item, existing)}
            onLocate={app.locatePlace}
            onDeleteSpot={(spot) => app.deleteItem('spots', spot)}
            onSaveTicket={(item, existing) => app.saveItem('tickets', item, existing)}
            onDeleteTicket={(ticket) => app.deleteItem('tickets', ticket)}
            onSaveTheme={(item, existing) => app.saveItem('days', item, existing)}
            isOwner={app.isOwner}
            onImport={(content) => app.importTrip(content, data.trip.id)}
            selectedKey={activeDayKey}
            onSelectDay={setDayKey}
            enterAt={contentAt}
          />
        )}

        {currentTab === 'expenses' && (
          <ExpenseTracker
            data={data}
            isLoading={app.isLoading}
            onReload={app.reload}
            onSave={(item, existing) => app.saveItem('expenses', item, existing)}
            onDelete={(expense) => app.deleteItem('expenses', expense)}
          />
        )}

        {currentTab === 'todos' && (
          <ChecklistView
            data={data}
            isLoading={app.isLoading}
            savingCount={app.savingCount}
            onReload={app.reload}
            onToggle={app.toggleDone}
            onSave={app.saveChecklistEntry}
            onDelete={(entry) => app.deleteItem('checklist', entry)}
          />
        )}
      </main>

      {isEditingTrip && (
        <TripFormModal
          trip={data.trip}
          canSetPlace={app.canSetPlace}
          onClose={() => setIsEditingTrip(false)}
          onSave={async (item) => {
            await app.saveTrip(item, data.trip);
            setIsEditingTrip(false);
          }}
        />
      )}

      {createPortal(
          <div className="fixed bottom-6 right-6 z-[990] flex flex-col items-center gap-[12px] pointer-events-auto">
            {/* 回到圖台按鈕 (位於 totop 上方，使用 Map icon) */}
            <Button
              id="scroll-to-map-btn"
              type="button"
              onClick={() => {
                const scrollToMap = () => {
                  const el = document.getElementById('itinerary-map-section');
                  if (el) {
                    const header = document.querySelector('header');
                    const headerHeight = header ? header.getBoundingClientRect().height : 135;
                    const targetTop = el.getBoundingClientRect().top + window.scrollY - headerHeight - 12;
                    window.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
                  }
                };

                if (currentTab !== 'itinerary') {
                  setCurrentTab('itinerary');
                  setTimeout(scrollToMap, 100);
                } else {
                  scrollToMap();
                }
              }}
              variant="outline"
              size="icon-lg"
              title="回到圖台"
              aria-label="回到圖台"
            >
              <Map />
            </Button>

            {/* Back to Top Floating Button */}
            <Button
              id="back-to-top-btn"
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              size="icon-lg"
              className="border-page"
              title="回到上方"
              aria-label="回到上方"
            >
              <ArrowUp />
            </Button>
          </div>,
        document.body
      )}

      {links.length > 0 && (
        <footer className="bg-page border-t border-line py-3.5 mt-6 desktop:mt-0 desktop:mx-10 desktop:col-start-2 text-small">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 desktop:max-w-none desktop:px-0 flex flex-wrap items-center justify-center desktop:justify-start gap-4 sm:gap-6 text-ink">
            {links.map((link) => (
              <a
                key={link.id}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline underline-offset-4 flex items-center"
              >
                <span>{link.title}</span>
                <ExternalLink className="w-3.5 h-3.5 ml-1 text-muted-foreground" />
              </a>
            ))}
          </div>
        </footer>
      )}
    </div>
  );
};
