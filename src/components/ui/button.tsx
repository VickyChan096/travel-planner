import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';

// 來自 shadcn/ui（base-nova）。改過的地方：手機和平板高 44px 比較好按，桌機 32px；字最小 14px；圖示按鈕是正圓；拿掉沒用到的種類
const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 border border-transparent bg-clip-padding text-[16px] font-bold whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:translate-y-px disabled:pointer-events-none disabled:opacity-50 desktop:text-[14px] [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5 desktop:[&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/80',
        outline: 'border-input bg-background hover:bg-muted',
        ghost: 'hover:bg-muted',
      },
      size: {
        default: 'h-11 rounded-lg px-5 desktop:h-8 desktop:px-3',
        lg: 'h-11 rounded-lg px-5 desktop:text-[16px]', // 登入用，桌機也維持大顆
        icon: 'size-11 rounded-full desktop:size-8',
        'icon-lg': 'size-12 rounded-full [&_svg:not([class*=size-])]:size-6 desktop:[&_svg:not([class*=size-])]:size-5', // 右下角浮動按鈕
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  }
);

function Button({ className, variant, size, ...props }: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return <ButtonPrimitive data-slot="button" className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export { Button, buttonVariants };
