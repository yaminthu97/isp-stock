import { requireUser } from '@/lib/dal'
import { prisma } from '@/lib/prisma'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ListPagination } from '@/components/list-pagination'
import { SerialHistoryDialog } from './serial-history-dialog'

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'destructive'> = {
  IN_STOCK: 'secondary',
  WITH_TEAM: 'default',
  INSTALLED: 'default',
  RETURNED: 'secondary',
  DAMAGED: 'destructive',
  LOST: 'destructive',
}

const PAGE_SIZE = 20

export default async function SerialsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; materialId?: string; page?: string }>
}) {
  await requireUser()
  const { q, status, materialId, page: pageParam } = await searchParams
  const page = Math.max(1, Number(pageParam) || 1)

  const materials = await prisma.material.findMany({ where: { trackingType: 'SERIAL' }, orderBy: { code: 'asc' } })

  const where = {
    ...(q ? { serialNumber: { contains: q, mode: 'insensitive' as const } } : {}),
    ...(status ? { status: status as 'IN_STOCK' | 'WITH_TEAM' | 'INSTALLED' | 'RETURNED' | 'DAMAGED' | 'LOST' } : {}),
    ...(materialId ? { materialId } : {}),
  }

  const [serials, total] = await Promise.all([
    prisma.materialSerial.findMany({
      where,
      include: { material: true, currentTeam: true },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.materialSerial.count({ where }),
  ])

  // One bulk query instead of one-history-query-per-row.
  const history = await prisma.stockTransaction.findMany({
    where: { serialId: { in: serials.map((s) => s.id) } },
    include: { fromTeam: true, toTeam: true, performedBy: true },
    orderBy: { occurredAt: 'asc' },
  })
  const historyBySerialId = new Map<string, typeof history>()
  for (const tx of history) {
    if (!tx.serialId) continue
    historyBySerialId.set(tx.serialId, [...(historyBySerialId.get(tx.serialId) ?? []), tx])
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Serials</h1>
        <p className="text-sm text-muted-foreground">
          Every ONU / ONU Dual unit is tracked individually. Serials are registered and installed from the work order
          import flow — search here to see a serial&apos;s full history.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Serial Numbers</CardTitle>
          <CardDescription>{total} shown</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form className="flex flex-wrap items-center gap-2" action="/serials">
            <Input name="q" defaultValue={q} placeholder="Search serial number…" className="max-w-sm" />
            <NativeSelect name="materialId" defaultValue={materialId ?? ''}>
              <option value="">All materials</option>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} — {m.name}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect name="status" defaultValue={status ?? ''}>
              <option value="">All statuses</option>
              <option value="IN_STOCK">In Stock</option>
              <option value="WITH_TEAM">With Team</option>
              <option value="INSTALLED">Installed</option>
              <option value="RETURNED">Returned</option>
              <option value="DAMAGED">Damaged</option>
              <option value="LOST">Lost</option>
            </NativeSelect>
            <Button type="submit" variant="outline">
              Search
            </Button>
          </form>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Serial Number</TableHead>
                <TableHead>Material</TableHead>
                <TableHead>Brand</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Team</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {serials.map((serial) => (
                <TableRow key={serial.id}>
                  <TableCell className="font-mono">{serial.serialNumber}</TableCell>
                  <TableCell>{serial.material.code}</TableCell>
                  <TableCell>{serial.brand ?? '—'}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[serial.status] ?? 'secondary'}>{serial.status.replaceAll('_', ' ')}</Badge>
                  </TableCell>
                  <TableCell>{serial.currentTeam?.code ?? 'Company'}</TableCell>
                  <TableCell className="text-right">
                    <SerialHistoryDialog
                      serialNumber={serial.serialNumber}
                      history={historyBySerialId.get(serial.id) ?? []}
                      trigger={
                        <Button variant="ghost" size="sm">
                          History
                        </Button>
                      }
                    />
                  </TableCell>
                </TableRow>
              ))}
              {serials.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    No serials found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          <ListPagination basePath="/serials" searchParams={{ q, status, materialId }} page={page} pageSize={PAGE_SIZE} total={total} />
        </CardContent>
      </Card>
    </div>
  )
}
