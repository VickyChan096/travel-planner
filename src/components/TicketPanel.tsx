import React, { useState } from 'react';
import { Modal } from './Modals';
import { Ticket } from '../data/tripApi';
import { shortDate, sortTickets, ticketDuration } from '../data/tripView';
import { Bus, ChevronDown, LucideIcon, Plane, Ship, Ticket as TicketIcon, TrainFront } from 'lucide-react';

const TICKET_ICONS: Record<string, LucideIcon> = { 高鐵: TrainFront, 台鐵: TrainFront, 客運: Bus, 飛機: Plane, 船: Ship };

export const TicketPanel: React.FC<{ tickets: Ticket[] }> = ({ tickets }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <section className="border-y border-line">
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full min-h-[52px] flex items-center justify-between text-left cursor-pointer hover:underline underline-offset-4"
      >
        <span className="text-body font-bold">
          交通票券 <span className="ml-1 text-small font-normal text-muted-foreground">{tickets.length} 張</span>
        </span>
        <ChevronDown className={`w-5 h-5 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
      </button>

      {isExpanded && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10">
          {sortTickets(tickets).map((ticket) => {
            const Icon = TICKET_ICONS[ticket.type] || TicketIcon;
            return (
              <div key={ticket.id} className="py-5 border-t border-line">
                <p className="flex justify-between text-small">
                  <span className="font-bold">{[ticket.kind, ticket.type].filter(Boolean).join('・')}</span>
                  <span className="text-muted-foreground">{ticket.date && shortDate(ticket.date)}</span>
                </p>

                <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-place font-black">{ticket.departure || '--:--'}</p>
                    <p className="text-small break-words">{ticket.from}</p>
                  </div>

                  <div className="text-center text-small text-muted-foreground">
                    <p>{ticketDuration(ticket)}</p>
                    <p className="flex items-center justify-center gap-1.5 my-1 text-ink">
                      <span className="w-5 border-t border-line-strong" />
                      <Icon className={`w-4 h-4 ${ticket.type === '飛機' ? 'rotate-90' : ''}`} />
                      <span className="w-5 border-t border-line-strong" />
                    </p>
                    <p className="text-ink font-medium">{ticket.number}</p>
                    <p>{ticket.company}</p>
                  </div>

                  <div className="min-w-0 text-right">
                    <p className="font-display text-place font-black">{ticket.arrival || '--:--'}</p>
                    <p className="text-small break-words">{ticket.to}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

/** 捲動後固定在上方的精簡版：當天票券的時間和路線 */
export const DayTickets: React.FC<{ tickets: Ticket[] }> = ({ tickets }) => (
  <ul className="flex gap-6 min-w-0">
    {sortTickets(tickets).map((ticket) => (
      <li key={ticket.id} className="min-w-0">
        <span className="block font-display text-body font-black leading-snug">
          {ticket.departure || '--:--'} → {ticket.arrival || '--:--'}
        </span>
        <span className="block text-small text-muted-foreground truncate">
          {ticket.from} → {ticket.to}
        </span>
      </li>
    ))}
  </ul>
);

/** 一張紙票券：左邊是時間和路線，右邊存根是班次 */
const TicketCard: React.FC<{ ticket: Ticket; isLarge?: boolean }> = ({ ticket, isLarge }) => (
  <span className={`ticket-card ${isLarge ? 'is-large' : ''}`}>
    <span className="ticket-body">
      <span className="block text-small text-muted-foreground truncate">
        {[ticket.kind, ticket.type, isLarge && ticket.date && shortDate(ticket.date)].filter(Boolean).join('・')}
      </span>
      <span className={`block font-display font-black leading-snug ${isLarge ? 'text-place' : 'text-note'}`}>
        {ticket.departure || '--:--'} → {ticket.arrival || '--:--'}
      </span>
      <span className="block text-small text-muted-foreground truncate">
        {ticket.from} → {ticket.to}
        {isLarge && ticketDuration(ticket) && `・${ticketDuration(ticket)}`}
      </span>
    </span>
    <span className="ticket-stub">
      {ticket.number || ticket.type}
      {isLarge && ticket.company && <span className="block font-normal text-muted-foreground">{ticket.company}</span>}
    </span>
  </span>
);

/** 桌機版：當天的票券疊在標題右邊，點開看全部 */
export const TicketStack: React.FC<{ tickets: Ticket[]; dayLabel: string }> = ({ tickets, dayLabel }) => {
  const [isOpen, setIsOpen] = useState(false);
  const sorted = sortTickets(tickets);
  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        title="查看當天的交通票券"
        aria-label={`查看${dayLabel}的 ${tickets.length} 張交通票券`}
        className="ticket-stack cursor-pointer"
        style={{ '--count': Math.min(tickets.length, 3) } as React.CSSProperties}
      >
        {sorted.slice(0, 3).map((ticket, index) => (
          <span key={ticket.id} className="ticket-layer" style={{ '--i': index } as React.CSSProperties} aria-hidden={index > 0}>
            <TicketCard ticket={ticket} />
          </span>
        ))}
      </button>
      {isOpen && (
        <Modal title={`${dayLabel}的交通票券（${tickets.length} 張）`} maxWidth="max-w-xl" isBusy={false} onClose={() => setIsOpen(false)}>
          <ul className="space-y-4">
            {sorted.map((ticket) => (
              <li key={ticket.id} className="ticket">
                <TicketCard ticket={ticket} isLarge />
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  );
};
