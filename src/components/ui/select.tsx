import { Select as SelectPrimitive } from '@base-ui/react/select';
import { cn } from 'cn';
import { CheckIcon, ChevronDownIcon } from 'lucide-react';
import { fieldClass } from './input';

// 來自 shadcn/ui（base-nova）。平常的外觀和 Input 一樣是底線；選項在手機上比較高，比較好按
const Select = SelectPrimitive.Root;

function SelectTrigger({ className, ...props }: Omit<SelectPrimitive.Trigger.Props, 'children'>) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      className={cn(
        fieldClass,
        'flex cursor-pointer items-center justify-between gap-2 text-left focus:border-b focus:pb-[7px] focus-visible:border-b-[3px] focus-visible:pb-[5px] data-popup-open:border-b-[3px] data-popup-open:pb-[5px]',
        className
      )}
      {...props}
    >
      <SelectPrimitive.Value data-slot="select-value" className="truncate" />
      <SelectPrimitive.Icon render={<ChevronDownIcon className="size-4 shrink-0" />} />
    </SelectPrimitive.Trigger>
  );
}

function SelectContent({ className, children, ...props }: SelectPrimitive.Popup.Props) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner sideOffset={4} align="start" alignItemWithTrigger={false} className="isolate z-[10001]">
        <SelectPrimitive.Popup
          data-slot="select-content"
          className={cn(
            'max-h-[min(var(--available-height),360px)] min-w-(--anchor-width) overflow-y-auto border border-input bg-popover p-1 font-body text-popover-foreground outline-none duration-100 data-open:animate-in data-open:fade-in-0',
            className
          )}
          {...props}
        >
          <SelectPrimitive.List>{children}</SelectPrimitive.List>
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  );
}

function SelectItem({ className, children, ...props }: SelectPrimitive.Item.Props) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        'relative flex min-h-11 cursor-pointer items-center pr-9 pl-2.5 text-[16px] outline-none select-none data-highlighted:bg-accent data-selected:font-bold desktop:min-h-8 desktop:text-[14px]',
        className
      )}
      {...props}
    >
      <SelectPrimitive.ItemText className="whitespace-nowrap">{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="absolute right-2.5">
        <CheckIcon className="size-4" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}

export { Select, SelectContent, SelectItem, SelectTrigger };
