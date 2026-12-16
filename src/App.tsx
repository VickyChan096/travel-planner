import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { isScriptUrl, TripData } from './data/tripApi';
import { useTrips } from './data/useTrips';
import { ChecklistView } from './components/ChecklistView';
import { ConnectScreen } from './components/ConnectScreen';
import { ExpenseTracker } from './components/ExpenseTracker';
import { Header } from './components/Header';
import { ItineraryView } from './components/ItineraryView';
import { TripListScreen } from './components/TripListScreen';
import { NavigationTab } from './types';
import { ArrowUp, ExternalLink, Map, RefreshCw } from 'lucide-react';

/** 邀請連結的格式是 #trip=腳本網址，不含邀請碼。 */
function readInvitedUrl(): string {
  const url = new URLSearchParams(location.hash.slice(1)).get('trip') || '';
  return isScriptUrl(url) ? url : '';
}

export default function App() {
  const app = useTrips();
  const { connection, data } = app;
  const [invitedUrl, setInvitedUrl] = useState(readInvitedUrl);
  const title = data?.trip.name;

  useEffect(() => {
    document.title = title || '旅行規劃';
  }, [title]);

  if (!connection || (invitedUrl && invitedUrl !== connection.url)) {
    return (
      <ConnectScreen
        key={app.error}
        invitedUrl={invitedUrl}
        notice={app.error}
        onConnect={async (next) => {
          await app.connect(next);
          history.replaceState(null, '', location.pathname);
          setInvitedUrl('');
        }}
      />
    );
  }

  if (!app.tripId) {
    return (
      <TripListScreen
        trips={app.trips}
        scriptUrl={connection.url}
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

  const leave = () => (app.isOwner ? app.openTrip(null) : app.disconnect());

  if (!data) {
    return (
      <main className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-4 p-5 text-slate-600">
        {app.error ? (
          <>
            <p role="alert">{app.error}</p>
            <div className="flex gap-2">
              <button type="button" onClick={app.reload} className="px-5 py-2 rounded-lg bg-[#1f7766] text-white font-bold cursor-pointer">
                再試一次
              </button>
              <button type="button" onClick={leave} className="px-5 py-2 rounded-lg hover:bg-slate-100 font-semibold cursor-pointer">
                {app.isOwner ? '所有旅行' : '離開'}
              </button>
            </div>
          </>
        ) : (
          <>
            <RefreshCw className="w-6 h-6 animate-spin text-[#1f7766]" />
            <p>正在讀取行程…</p>
          </>
        )}
      </main>
    );
  }

  return <TripScreen key={data.trip.id} data={data} app={app} onLeave={leave} />;
}

interface TripScreenProps {
  data: TripData;
  app: ReturnType<typeof useTrips>;
  onLeave: () => void;
}

const TripScreen: React.FC<TripScreenProps> = ({ data, app, onLeave }) => {
  const [currentTab, setCurrentTab] = useState<NavigationTab>('itinerary');
  const links = data.links.filter((link) => /^https?:\/\//i.test(link.url));

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900 selection:bg-[#1f7766] selection:text-white">
      <Header currentTab={currentTab} onSelectTab={setCurrentTab} data={data} isOwner={app.isOwner} onLeave={onLeave} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {app.error && (
          <p role="alert" className="mb-4 px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-800">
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
            {/* 回到圖台按鈕 (位於 totop 上方，樣式比照淺綠色按鈕，使用 Map icon) */}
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
              className="w-12 h-12 rounded-full bg-[#e8f1ef] text-[#1f7766] border border-[#c5e1dc] shadow-xl flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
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
              className="w-12 h-12 rounded-full bg-slate-900 hover:bg-black active:scale-95 text-white border-2 border-white/20 shadow-2xl flex items-center justify-center transition-all cursor-pointer"
              title="回到上方"
              aria-label="回到上方"
            >
              <ArrowUp className="w-6 h-6 text-white stroke-[2.5]" />
            </button>
          </div>,
        document.body
      )}

      {links.length > 0 && (
        <footer className="bg-white border-t border-slate-200 py-3.5 mt-6 text-sm">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-center gap-4 sm:gap-6 text-slate-700">
            {links.map((link) => (
              <a
                key={link.id}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#1f7766] transition flex items-center"
              >
                <span>{link.title}</span>
                <ExternalLink className="w-3.5 h-3.5 ml-1 text-slate-400" />
              </a>
            ))}
          </div>
        </footer>
      )}
    </div>
  );
};
