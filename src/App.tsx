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
import { ItineraryView } from './components/ItineraryView';
import { LeaveModal } from './components/Modals';
import { StartScreen } from './components/StartScreen';
import { TripListScreen } from './components/TripListScreen';
import { NavigationTab } from './types';
import { ArrowUp, ExternalLink, Map, RefreshCw } from 'lucide-react';

const FADE_MS = 500; // 抵達後淡出地球的時間，要和 globe.css 一致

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
    setTimeout(() => setIsFadingOut(false), FADE_MS);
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
        <button type="button" onClick={app.reload} className="btn btn-primary">
          再試一次
        </button>
        <button type="button" onClick={leave} className="btn btn-text">
          {app.isOwner ? '所有旅行' : '離開'}
        </button>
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
          <TripScreen key={data.trip.id} data={data} app={app} onLeave={leave} />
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
}

const TripScreen: React.FC<TripScreenProps> = ({ data, app, onLeave }) => {
  const [currentTab, setCurrentTab] = useState<NavigationTab>('itinerary');
  const color = tripColor(data.trip);
  const links = data.links.filter((link) => /^https?:\/\//i.test(link.url));

  return (
    <div
      className="min-h-screen bg-page flex flex-col font-body text-ink selection:bg-invert selection:text-on-invert"
      style={color ? ({ '--trip': color } as React.CSSProperties) : undefined}
    >
      <Header currentTab={currentTab} onSelectTab={setCurrentTab} data={data} isOwner={app.isOwner} onLeave={onLeave} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-36">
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
            onDeleteSpot={(spot) => app.deleteItem('spots', spot)}
            isOwner={app.isOwner}
            onImport={(content) => app.importTrip(content, data.trip.id)}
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

      {createPortal(
          <div className="fixed bottom-6 right-6 z-[990] flex flex-col items-center gap-[12px] pointer-events-auto">
            {/* 回到圖台按鈕 (位於 totop 上方，使用 Map icon) */}
            <button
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
              className="w-12 h-12 rounded-button bg-surface text-ink border border-line-strong flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
              title="回到圖台"
              aria-label="回到圖台"
            >
              <Map className="w-6 h-6 stroke-[2.2]" />
            </button>

            {/* Back to Top Floating Button */}
            <button
              id="back-to-top-btn"
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="w-12 h-12 rounded-button bg-invert hover:bg-invert-hover active:scale-95 text-on-invert border border-page flex items-center justify-center transition-all cursor-pointer"
              title="回到上方"
              aria-label="回到上方"
            >
              <ArrowUp className="w-6 h-6 stroke-[2.5]" />
            </button>
          </div>,
        document.body
      )}

      {links.length > 0 && (
        <footer className="bg-page border-t border-line py-3.5 mt-6 text-small">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-center gap-4 sm:gap-6 text-ink">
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
