import * as React from 'react';
import { cn } from 'cn';
import { fieldClass } from './input';

// 來自 shadcn/ui（base-nova），外觀和 Input 相同，另外每行之間有淡淡的橫線（樣式在 index.css 的 .ruled-lines）
function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return <textarea data-slot="textarea" className={cn(fieldClass, 'ruled-lines', className)} {...props} />;
}

export { Textarea };
