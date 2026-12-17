import React, { lazy, Suspense, useState } from 'react';
import { inviteLink, Trip, TripImport, TripInput } from '../data/tripApi';
import { tripDates } from '../data/tripView';
import { DeleteModal, TripFormModal } from './Modals';
import { TripCover } from './TripCover';
import { Check, ChevronRight, Edit3, FileText, LogOut, Plus, RefreshCw, Trash2, UserPlus } from 'lucide-react';

const TripFileModal = lazy(() => import('./TripFileModal'));

interface TripListScreenProps {
  trips: Trip[];
  scriptUrl: string;
  canSetPlace: boolean;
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
  canSetPlace,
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
  const linkClass = 'min-h-[32px] flex items-center gap-1.5 text-small underline-offset-4 hover:underline cursor-pointer';
  const visibleTrips = trips.filter((trip) => !trip.archived);

  const copyInvite = async (trip: Trip) => {
    const code = trip.inviteCode || '';
    const link = inviteLink({ url: scriptUrl, code });
    await navigator.clipboard.writeText(`一起規劃「${trip.name}」，打開連結就可以加入：\n${link}\n如果需要邀請碼：${code}`);
    setCopiedId(trip.id);
    setTimeout(() => setCopiedId(''), 2500);
  };

  return (
    <>
      <h1 className="start-title">
        <span>Travel</span> <span>Planner</span>
      </h1>
      <p className="text-small tablet:text-body leading-normal text-balance">
        <span className="inline-block">選一趟旅行出發，</span>
        <span className="inline-block">這次你想翻開哪一頁？</span>
      </p>

      {error && (
        <p role="alert" className="alert-text mt-3">
          {error}
        </p>
      )}

      <ul className="start-list divide-y divide-line">
        {visibleTrips.map((trip) => (
          <li key={trip.id} className="pt-2.5">
            <button type="button" onClick={() => onOpen(trip.id)} className="group w-full flex items-center gap-3 text-left cursor-pointer">
              <TripCover trip={trip} isSmall />
              <span className="flex-1 min-w-0">
                <span className="block text-body leading-snug font-medium truncate group-hover:underline underline-offset-4">
                  {trip.name}
                </span>
                <span className="block text-small text-muted-foreground truncate">
                  {[tripDates(trip), trip.destination, trip.members.join('、')].filter(Boolean).join('・')}
                </span>
              </span>
              <ChevronRight className="w-4 h-4 shrink-0" />
            </button>
            <div className="flex items-center justify-end gap-5">
              <button type="button" onClick={() => copyInvite(trip)} className={linkClass}>
                {copiedId === trip.id ? <Check className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                {copiedId === trip.id ? '已複製，貼給旅伴吧' : '複製邀請'}
              </button>
              <button type="button" onClick={() => setEditing(trip)} className={linkClass} aria-label={`編輯${trip.name}`}>
                <Edit3 className="w-3.5 h-3.5" />
                編輯
              </button>
              <button type="button" onClick={() => setDeleting(trip)} className={linkClass} aria-label={`刪除${trip.name}`}>
                <Trash2 className="w-3.5 h-3.5" />
                刪除
              </button>
            </div>
          </li>
        ))}
      </ul>

      {visibleTrips.length === 0 && <p className="py-4 text-muted-foreground">{isLoading ? '讀取中…' : '還沒有旅行，先新增一趟吧'}</p>}

      <div className="start-actions flex items-center gap-2">
        <div className="-ml-3 mr-auto flex">
          <button
            type="button"
            onClick={onReload}
            disabled={isLoading}
            className="w-11 h-11 rounded-button flex items-center justify-center shrink-0 hover:bg-subtle cursor-pointer disabled:cursor-default"
            title="重新載入"
            aria-label="重新載入"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onDisconnect}
            className="w-11 h-11 rounded-button flex items-center justify-center shrink-0 hover:bg-subtle cursor-pointer"
            title="中斷連接"
            aria-label="中斷連接"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
        <button type="button" onClick={() => setEditing('new')} className="btn btn-primary px-4! text-small!">
          <Plus className="w-4 h-4" />
          新增旅行
        </button>
        <button type="button" onClick={() => setIsFileOpen(true)} className="btn btn-secondary px-4! text-small!">
          <FileText className="w-4 h-4" />
          匯入行程
        </button>
      </div>

      {editing && (
        <TripFormModal
          trip={editing === 'new' ? undefined : editing}
          canSetPlace={canSetPlace}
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
