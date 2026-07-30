import { requireUser } from '@/lib/dal'
import { prisma } from '@/lib/prisma'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ListPagination } from '@/components/list-pagination'
import { MaterialFormDialog } from './material-form-dialog'
import { ToggleActiveButton } from './toggle-active-button'

const PAGE_SIZE = 20

export default async function MaterialsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tracking?: string; status?: string; page?: string }>
}) {
  const user = await requireUser()
  const canManage = user.role === 'ADMIN' || user.role === 'MANAGER'
  const { q, tracking, status, page: pageParam } = await searchParams
  const page = Math.max(1, Number(pageParam) || 1)

  const where = {
    ...(q ? { OR: [{ code: { contains: q, mode: 'insensitive' as const } }, { name: { contains: q, mode: 'insensitive' as const } }] } : {}),
    ...(tracking ? { trackingType: tracking as 'SERIAL' | 'QUANTITY' } : {}),
    ...(status ? { isActive: status === 'active' } : {}),
  }

  const [materials, total] = await Promise.all([
    prisma.material.findMany({ where, orderBy: { code: 'asc' }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.material.count({ where }),
  ])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Materials</h1>
          <p className="text-sm text-muted-foreground">The material master — every stock transaction references one of these codes.</p>
        </div>
        {canManage && <MaterialFormDialog trigger={<Button>New Material</Button>} />}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Material Master</CardTitle>
          <CardDescription>{total} materials</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form className="flex flex-wrap items-center gap-2" action="/materials">
            <Input name="q" defaultValue={q} placeholder="Search code or name…" className="max-w-xs" />
            <NativeSelect name="tracking" defaultValue={tracking ?? ''}>
              <option value="">All tracking types</option>
              <option value="QUANTITY">Quantity</option>
              <option value="SERIAL">Serial</option>
            </NativeSelect>
            <NativeSelect name="status" defaultValue={status ?? ''}>
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </NativeSelect>
            <Button type="submit" variant="outline">
              Filter
            </Button>
          </form>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Tracking</TableHead>
                <TableHead>Unit</TableHead>
                <TableHead>Status</TableHead>
                {canManage && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {materials.map((material) => (
                <TableRow key={material.id}>
                  <TableCell className="font-mono">{material.code}</TableCell>
                  <TableCell>{material.name}</TableCell>
                  <TableCell>
                    <Badge variant={material.trackingType === 'SERIAL' ? 'default' : 'secondary'}>
                      {material.trackingType}
                    </Badge>
                  </TableCell>
                  <TableCell>{material.unit}</TableCell>
                  <TableCell>
                    <Badge variant={material.isActive ? 'default' : 'secondary'}>
                      {material.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                  {canManage && (
                    <TableCell className="flex justify-end gap-2">
                      <MaterialFormDialog material={material} trigger={<Button variant="outline" size="sm">Edit</Button>} />
                      <ToggleActiveButton id={material.id} isActive={material.isActive} />
                    </TableCell>
                  )}
                </TableRow>
              ))}
              {materials.length === 0 && (
                <TableRow>
                  <TableCell colSpan={canManage ? 6 : 5} className="text-center text-muted-foreground">
                    No materials found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          <ListPagination basePath="/materials" searchParams={{ q, tracking, status }} page={page} pageSize={PAGE_SIZE} total={total} />
        </CardContent>
      </Card>
    </div>
  )
}
