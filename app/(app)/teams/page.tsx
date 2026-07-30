import { requireUser } from '@/lib/dal'
import { prisma } from '@/lib/prisma'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ListPagination } from '@/components/list-pagination'
import { TeamFormDialog } from './team-form-dialog'
import { ToggleActiveButton } from './toggle-active-button'

const PAGE_SIZE = 20

export default async function TeamsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>
}) {
  const user = await requireUser()
  const canManage = user.role === 'ADMIN' || user.role === 'MANAGER'
  const { q, status, page: pageParam } = await searchParams
  const page = Math.max(1, Number(pageParam) || 1)

  const where = {
    ...(q ? { OR: [{ code: { contains: q, mode: 'insensitive' as const } }, { name: { contains: q, mode: 'insensitive' as const } }] } : {}),
    ...(status ? { isActive: status === 'active' } : {}),
  }

  const [teams, total] = await Promise.all([
    prisma.team.findMany({
      where,
      orderBy: { code: 'asc' },
      include: { _count: { select: { users: true } } },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.team.count({ where }),
  ])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Teams</h1>
          <p className="text-sm text-muted-foreground">Installation teams. Stock is issued to a team before customers are assigned.</p>
        </div>
        {canManage && <TeamFormDialog trigger={<Button>New Team</Button>} />}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Teams</CardTitle>
          <CardDescription>{total} teams</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form className="flex flex-wrap items-center gap-2" action="/teams">
            <Input name="q" defaultValue={q} placeholder="Search code or name…" className="max-w-xs" />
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
                <TableHead>Members</TableHead>
                <TableHead>Status</TableHead>
                {canManage && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {teams.map((team) => (
                <TableRow key={team.id}>
                  <TableCell className="font-mono">{team.code}</TableCell>
                  <TableCell>{team.name}</TableCell>
                  <TableCell>{team._count.users}</TableCell>
                  <TableCell>
                    <Badge variant={team.isActive ? 'default' : 'secondary'}>
                      {team.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                  {canManage && (
                    <TableCell className="flex justify-end gap-2">
                      <TeamFormDialog team={team} trigger={<Button variant="outline" size="sm">Edit</Button>} />
                      <ToggleActiveButton id={team.id} isActive={team.isActive} />
                    </TableCell>
                  )}
                </TableRow>
              ))}
              {teams.length === 0 && (
                <TableRow>
                  <TableCell colSpan={canManage ? 5 : 4} className="text-center text-muted-foreground">
                    No teams found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          <ListPagination basePath="/teams" searchParams={{ q, status }} page={page} pageSize={PAGE_SIZE} total={total} />
        </CardContent>
      </Card>
    </div>
  )
}
