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

/** 開場面板的第二步：選一趟旅行出發。 */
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
  const linkClass = 'min-h-[44px] flex items-center gap-1.5 text-small underline-offset-4 hover:underline cursor-pointer';
  const visibleTrips = trips.filter((trip) => !trip.archived);

  const copyInvite = async (trip: Trip) => {
    // 連結本身不含邀請碼，所以只拿到連結的人打不開
    const link = `${location.origin}${location.pathname}#trip=${encodeURIComponent(scriptUrl)}`;
    await navigator.clipboard.writeText(`一起規劃「${trip.name}」\n${link}\n邀請碼：${trip.inviteCode}`);
    setCopiedId(trip.id);
    setTimeout(() => setCopiedId(''), 2500);
  };

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <h1 className="font-display text-title font-black text-balance">選一趟旅行出發</h1>
        <button
          type="button"
          onClick={onReload}
          disabled={isLoading}
          className="w-11 h-11 rounded-button flex items-center justify-center shrink-0 hover:bg-subtle cursor-pointer disabled:cursor-default"
          title="重新載入"
          aria-label="重新載入"
        >
          <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && (
        <p role="alert" className="alert-text mt-3">
          {error}
        </p>
      )}

      <ul className="mt-3 divide-y divide-line">
        {visibleTrips.map((trip) => (
          <li key={trip.id} className="pt-4 pb-1">
            <button type="button" onClick={() => onOpen(trip.id)} className="group w-full flex items-center gap-3 text-left cursor-pointer">
              <TripCover trip={trip} />
              <span className="flex-1 min-w-0">
                <span className="block font-display text-note leading-snug font-black truncate group-hover:underline underline-offset-4 decoration-[3px]">
                  {trip.name}
                </span>
                <span className="block text-small text-muted truncate">
                  {[tripDates(trip), trip.destination, trip.members.join('、')].filter(Boolean).join('・')}
                </span>
                <span className="block text-small text-muted">花費 {formatMoney(trip.spent, trip.homeCurrency)}</span>
              </span>
              <ChevronRight className="w-5 h-5 shrink-0" />
            </button>
            <div className="flex items-center gap-5">
              <button type="button" onClick={() => copyInvite(trip)} className={`${linkClass} mr-auto`}>
                {copiedId === trip.id ? <Check className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                {copiedId === trip.id ? '已複製，貼給旅伴吧' : '複製邀請訊息'}
              </button>
              <button type="button" onClick={() => setEditing(trip)} className={linkClass} aria-label={`編輯${trip.name}`}>
                <Edit3 className="w-4 h-4" />
                編輯
              </button>
              <button type="button" onClick={() => setDeleting(trip)} className={linkClass} aria-label={`刪除${trip.name}`}>
                <Trash2 className="w-4 h-4" />
                刪除
              </button>
            </div>
          </li>
        ))}
      </ul>

      {visibleTrips.length === 0 && <p className="py-4 text-muted">{isLoading ? '讀取中…' : '還沒有旅行，先新增一趟吧'}</p>}

      <div className="mt-4 space-y-2.5">
        <button type="button" onClick={() => setEditing('new')} className="btn btn-primary w-full">
          <Plus className="w-5 h-5" />
          新增旅行
        </button>
        <button type="button" onClick={() => setIsFileOpen(true)} className="btn btn-secondary w-full">
          <FileText className="w-5 h-5" />
          用 AI 或檔案新增旅行
        </button>
        <button type="button" onClick={onDisconnect} className={`${linkClass} mx-auto`}>
          <LogOut className="w-4 h-4" />
          中斷連接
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
          <TripFileModal
            canEditTrip
            onClose={() => setIsFileOpen(false)}
            onImport={async (content) => {
              await onImport(content);
              setIsFileOpen(false);
            }}
          />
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
    </>
  );
};
