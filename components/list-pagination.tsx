import Link from 'next/link'
import { Button } from '@/components/ui/button'

// Server-rendered pagination — reads/writes the `page` query param while
// preserving every other search/filter param already on the URL, so no
// client JS is needed just to page through a list.
export function ListPagination({
  basePath,
  searchParams,
  page,
  pageSize,
  total,
  pageParam = 'page',
}: {
  basePath: string
  searchParams: Record<string, string | undefined>
  page: number
  pageSize: number
  total: number
  // Override when a page hosts more than one paginated list (e.g. /billing's
  // batches and plans), so each list's page number lives in its own param.
  pageParam?: string
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  function hrefFor(targetPage: number) {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(searchParams)) {
      if (value && key !== pageParam) params.set(key, value)
    }
    params.set(pageParam, String(targetPage))
    return `${basePath}?${params.toString()}`
  }

  return (
    <div className="flex items-center justify-between gap-4 pt-2">
      <span className="text-xs text-muted-foreground">
        {total === 0 ? 'No results' : `Showing ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} of ${total}`}
      </span>
      <div className="flex items-center gap-2">
        {page > 1 ? (
          <Button variant="outline" size="sm" render={<Link href={hrefFor(page - 1)} />}>
            Previous
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled>
            Previous
          </Button>
        )}
        <span className="text-xs text-muted-foreground">
          Page {page} of {totalPages}
        </span>
        {page < totalPages ? (
          <Button variant="outline" size="sm" render={<Link href={hrefFor(page + 1)} />}>
            Next
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled>
            Next
          </Button>
        )}
      </div>
    </div>
  )
}
