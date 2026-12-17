import * as React from 'react';
import { Input as InputPrimitive } from '@base-ui/react/input';
import { cn } from 'cn';

// 來自 shadcn/ui（base-nova）。外觀改成只有底線，輸入中時底線變粗
const fieldClass =
  'w-full min-w-0 min-h-[42px] rounded-none border-b border-input bg-transparent px-0 pt-[5px] pb-[7px] text-[16px] leading-[1.75] font-medium text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground focus:border-b-[3px] focus:pb-[5px] disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-b-[3px] aria-invalid:pb-[5px]';

function Input({ className, ...props }: React.ComponentProps<'input'>) {
  return <InputPrimitive data-slot="input" className={cn(fieldClass, className)} {...props} />;
}

export { Input, fieldClass };
