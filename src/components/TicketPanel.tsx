import React, { useState } from 'react';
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
