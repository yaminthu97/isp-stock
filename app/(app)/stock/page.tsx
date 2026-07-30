import { requireUser } from '@/lib/dal'
import { prisma } from '@/lib/prisma'
import type { TransactionType } from '@/generated/prisma/enums'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ListPagination } from '@/components/list-pagination'
import { NewTransactionDialog } from './new-transaction-dialog'

const TYPE_LABELS: Record<string, string> = {
  RECEIVE: 'Receive',
  TRANSFER: 'Transfer',
  RETURN: 'Return',
  ADJUSTMENT: 'Adjustment',
  LOST: 'Lost',
  DAMAGED: 'Damaged',
  FOUND: 'Found',
  INSTALL: 'Install',
  COMPLAINT_USE: 'Complaint Use',
}

function locationLabel(locationType: string, teamCode: string | undefined) {
  if (locationType === 'COMPANY') return 'Company'
  if (locationType === 'WRITEOFF') return 'Write-off'
  return teamCode ?? 'Team'
}

const PAGE_SIZE = 20

export default async function StockPage({
  searchParams,
}: {
  searchParams: Promise<{ materialId?: string; type?: string; teamId?: string; page?: string }>
}) {
  const user = await requireUser()
  const { materialId, type, teamId, page: pageParam } = await searchParams
  const page = Math.max(1, Number(pageParam) || 1)

  const [teams, materials, balances] = await Promise.all([
    prisma.team.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    // Serial-tracked materials (ONU/ONU Dual) are counted via MaterialSerial
    // status once serial tracking lands (build step 4) — this ledger covers
    // the quantity-tracked materials.
    prisma.material.findMany({ where: { isActive: true, trackingType: 'QUANTITY' }, orderBy: { code: 'asc' } }),
    prisma.stockBalance.findMany(),
  ])

  const txWhere = {
    ...(materialId ? { materialId } : {}),
    ...(type ? { type: type as TransactionType } : {}),
    ...(teamId ? { OR: [{ fromTeamId: teamId }, { toTeamId: teamId }] } : {}),
  }

  const [recentTransactions, total] = await Promise.all([
    prisma.stockTransaction.findMany({
      where: txWhere,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      orderBy: { occurredAt: 'desc' },
      include: { material: true, fromTeam: true, toTeam: true, performedBy: true },
    }),
    prisma.stockTransaction.count({ where: txWhere }),
  ])

  const balanceByKey = new Map(balances.map((b) => [`${b.materialId}:${b.locationKey}`, b.quantity]))
  const getBalance = (materialId: string, locationKey: string) => balanceByKey.get(`${materialId}:${locationKey}`) ?? 0

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Stock</h1>
          <p className="text-sm text-muted-foreground">
            Current balances are computed from the transaction ledger below — never edited directly.
          </p>
        </div>
        <NewTransactionDialog materials={materials} teams={teams} user={user} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Current Stock</CardTitle>
          <CardDescription>Quantity-tracked materials only</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Material</TableHead>
                <TableHead className="text-right">Company</TableHead>
                {teams.map((team) => (
                  <TableHead key={team.id} className="text-right">
                    {team.code}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {materials.map((material) => (
                <TableRow key={material.id}>
                  <TableCell className="font-mono">
                    {material.code} <span className="text-muted-foreground">{material.name}</span>
                  </TableCell>
                  <TableCell className="text-right">{getBalance(material.id, 'COMPANY')}</TableCell>
                  {teams.map((team) => (
                    <TableCell key={team.id} className="text-right">
                      {getBalance(material.id, team.id)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent Transactions</CardTitle>
          <CardDescription>{total} movements</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form className="flex flex-wrap items-center gap-2" action="/stock">
            <NativeSelect name="materialId" defaultValue={materialId ?? ''}>
              <option value="">All materials</option>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} — {m.name}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect name="type" defaultValue={type ?? ''}>
              <option value="">All types</option>
              {Object.entries(TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect name="teamId" defaultValue={teamId ?? ''}>
              <option value="">All teams</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code}
                </option>
              ))}
            </NativeSelect>
            <Button type="submit" variant="outline">
              Filter
            </Button>
          </form>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Material</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead>From</TableHead>
                <TableHead>To</TableHead>
                <TableHead>By</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentTransactions.map((tx) => (
                <TableRow key={tx.id}>
                  <TableCell className="whitespace-nowrap text-sm">{tx.occurredAt.toLocaleString()}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{TYPE_LABELS[tx.type] ?? tx.type}</Badge>
                  </TableCell>
                  <TableCell className="font-mono">{tx.material.code}</TableCell>
                  <TableCell className="text-right">{tx.quantity}</TableCell>
                  <TableCell>{locationLabel(tx.fromLocationType, tx.fromTeam?.code)}</TableCell>
                  <TableCell>{locationLabel(tx.toLocationType, tx.toTeam?.code)}</TableCell>
                  <TableCell>{tx.performedBy.name}</TableCell>
                  <TableCell className="text-muted-foreground">{tx.note ?? '—'}</TableCell>
                </TableRow>
              ))}
              {recentTransactions.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground">
                    No stock movements found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          <ListPagination basePath="/stock" searchParams={{ materialId, type, teamId }} page={page} pageSize={PAGE_SIZE} total={total} />
        </CardContent>
      </Card>
    </div>
  )
}
