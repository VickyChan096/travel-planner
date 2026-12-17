import * as React from 'react';
import { cn } from 'cn';
import { fieldClass } from './input';

// 來自 shadcn/ui（base-nova），外觀和 Input 相同
function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return <textarea data-slot="textarea" className={cn(fieldClass, className)} {...props} />;
}

export { Textarea };
