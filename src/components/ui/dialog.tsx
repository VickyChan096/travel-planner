import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { cn } from 'cn';

// 來自 shadcn/ui（base-nova）。四角是圓的，背景不模糊，用 tokens.css 的遮罩顏色；內容太長時在視窗裡捲動
const Dialog = DialogPrimitive.Root;
const DialogClose = DialogPrimitive.Close;
const DialogTitle = DialogPrimitive.Title;

function DialogOverlay({ className, ...props }: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      className={cn('fixed inset-0 z-[9999] bg-overlay duration-100 data-open:animate-in data-open:fade-in-0', className)}
      {...props}
    />
  );
}

function DialogContent({ className, children, ...props }: DialogPrimitive.Popup.Props) {
  return (
    <DialogPrimitive.Portal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        className={cn(
          'fixed top-1/2 left-1/2 z-[9999] max-h-[90dvh] w-[calc(100%-40px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-dialog border border-border bg-popover p-5 font-body text-popover-foreground outline-none [scrollbar-gutter:stable] sm:p-6',
          className
        )}
        {...props}
      >
        {children}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}

export { Dialog, DialogClose, DialogContent, DialogOverlay, DialogTitle };
