import { cn } from '@/lib/utils'

// A plain <select> styled to match components/ui/input.tsx — used inside
// GET-form filter bars (search/filter/pagination) where a real Base UI
// Select would need client JS just to submit on change. Native selects
// with a "name" attribute work with zero JS in a <form method="get">.
export function NativeSelect({ className, ...props }: React.ComponentProps<'select'>) {
  return (
    <select
      className={cn(
        'h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30',
        className
      )}
      {...props}
    />
  )
}
