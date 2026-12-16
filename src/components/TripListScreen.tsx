import React, { lazy, Suspense, useState } from 'react';
import { Trip, TripImport, TripInput } from '../data/tripApi';
import { formatMoney, tripDates } from '../data/tripView';
import { DeleteModal, TripFormModal } from './Modals';
import { TripCover } from './TripCover';
import { Check, ChevronRight, Edit3, FileText, LogOut, Plus, RefreshCw, Trash2, UserPlus } from 'lucide-react';

const TripFileModal = lazy(() => import('./TripFileModal'));

interface TripListScreenProps {
  trips: Trip[];
  scriptUrl: string;
  isLoading: boolean;
  error: string;
  onOpen: (tripId: string) => void;
  onReload: () => void;
  onSave: (item: TripInput, existing?: Trip) => Promise<void>;
  onDelete: (trip: Trip) => Promise<void>;
  onImport: (content: TripImport) => Promise<void>;
  onDisconnect: () => void;
}

export const TripListScreen: React.FC<TripListScreenProps> = ({
  trips,
  scriptUrl,
  isLoading,
  error,
  onOpen,
  onReload,
  onSave,
  onDelete,
  onImport,
  onDisconnect,
}) => {
  const [copiedId, setCopiedId] = useState('');
  const [deleting, setDeleting] = useState<Trip | null>(null);
  const [editing, setEditing] = useState<Trip | 'new' | null>(null);
  const [isFileOpen, setIsFileOpen] = useState(false);
  const visibleTrips = trips.filter((trip) => !trip.archived);

  const copyInvite = async (trip: Trip) => {
    // 連結本身不含邀請碼，所以只拿到連結的人打不開
    const link = `${location.origin}${location.pathname}#trip=${encodeURIComponent(scriptUrl)}`;
    await navigator.clipboard.writeText(`一起規劃「${trip.name}」\n${link}\n邀請碼：${trip.inviteCode}`);
    setCopiedId(trip.id);
    setTimeout(() => setCopiedId(''), 2500);
  };

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold">我的旅行</h1>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onReload}
              disabled={isLoading}
              className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-[#1f7766] hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
              title="重新載入"
              aria-label="重新載入"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-[#1f7766]' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onDisconnect}
              className="h-9 px-3 rounded-lg flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              中斷連接
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        {visibleTrips.map((trip) => (
          <div key={trip.id} className="bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition">
            <button
              type="button"
              onClick={() => onOpen(trip.id)}
              className="w-full p-4 flex items-center gap-3 text-left cursor-pointer"
            >
              <TripCover trip={trip} />
              <span className="flex-1 min-w-0">
                <span className="block text-base font-bold truncate">{trip.name}</span>
                <span className="block text-sm text-slate-500 truncate">
                  {[tripDates(trip), trip.destination, trip.members.join('、')].filter(Boolean).join('・')}
                </span>
                <span className="block text-sm text-slate-500">花費 {formatMoney(trip.spent, trip.homeCurrency)}</span>
              </span>
              <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
            </button>
            <div className="flex border-t border-slate-100">
            <button
              type="button"
              onClick={() => copyInvite(trip)}
              className="flex-1 px-4 py-2.5 flex items-center justify-center gap-1.5 text-sm font-medium text-[#1f7766] hover:bg-slate-50 transition cursor-pointer"
            >
              {copiedId === trip.id ? <Check className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              {copiedId === trip.id ? '已複製，貼給旅伴就可以了' : '複製邀請訊息'}
            </button>
            <button
              type="button"
              onClick={() => setEditing(trip)}
              className="px-4 py-2.5 border-l border-slate-100 flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              aria-label={`編輯${trip.name}`}
            >
              <Edit3 className="w-4 h-4" />
              編輯
            </button>
            <button
              type="button"
              onClick={() => setDeleting(trip)}
              className="px-4 py-2.5 border-l border-slate-100 flex items-center gap-1.5 text-sm text-slate-500 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
              aria-label={`刪除${trip.name}`}
            >
              <Trash2 className="w-4 h-4" />
              刪除
            </button>
            </div>
          </div>
        ))}

        {visibleTrips.length === 0 && (
          <p className="text-center text-sm text-slate-400 py-2">{isLoading ? '讀取中…' : '還沒有旅行，先新增一趟吧'}</p>
        )}

        <button
          type="button"
          onClick={() => setEditing('new')}
          className="w-full flex items-center justify-center py-3.5 px-4 rounded-lg bg-[#1f7766] hover:bg-[#175d50] text-white text-base font-bold transition cursor-pointer"
        >
          <Plus className="w-5 h-5 mr-1.5" />
          新增旅行
        </button>
        <button
          type="button"
          onClick={() => setIsFileOpen(true)}
          className="w-full flex items-center justify-center py-3 px-4 rounded-lg border border-[#1f7766] text-[#1f7766] hover:bg-[#1f7766]/5 text-base font-bold transition cursor-pointer"
        >
          <FileText className="w-5 h-5 mr-1.5" />
          用 AI 或檔案新增旅行
        </button>
      </div>

      {editing && (
        <TripFormModal
          trip={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSave={async (item) => {
            await onSave(item, editing === 'new' ? undefined : editing);
            setEditing(null);
          }}
        />
      )}

      {isFileOpen && (
        <Suspense fallback={null}>
          <TripFileModal canEditTrip onClose={() => setIsFileOpen(false)} onImport={onImport} />
        </Suspense>
      )}

      {deleting && (
        <DeleteModal
          title="確定要刪除這趟旅行嗎？"
          name={deleting.name}
          warning="它的行程、記帳、清單等所有分頁都會從試算表刪除，旅伴也會打不開。"
          mustTypeName
          onClose={() => setDeleting(null)}
          onDelete={async () => {
            await onDelete(deleting);
            setDeleting(null);
          }}
        />
      )}
    </main>
  );
};
