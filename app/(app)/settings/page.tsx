import { requireRole } from '@/lib/dal'
import { prisma } from '@/lib/prisma'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ListPagination } from '@/components/list-pagination'
import { CreateUserForm } from './create-user-form'
import { BillingColumnsForm } from './billing-columns-form'
import { DEFAULT_BILLING_COLUMNS, BILLING_COLUMNS_SETTING_KEY, BILLING_EXPORTABLE_FIELDS } from '@/lib/services/billing'

const PAGE_SIZE = 20

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; role?: string; page?: string }>
}) {
  await requireRole('ADMIN')
  const { q, role, page: pageParam } = await searchParams
  const page = Math.max(1, Number(pageParam) || 1)

  const userWhere = {
    ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' as const } }, { email: { contains: q, mode: 'insensitive' as const } }] } : {}),
    ...(role ? { role: role as 'ADMIN' | 'MANAGER' | 'TEAM_LEADER' | 'VIEWER' } : {}),
  }

  const [users, userTotal, teams, billingColumnsSetting] = await Promise.all([
    prisma.user.findMany({
      where: userWhere,
      include: { team: true },
      orderBy: { createdAt: 'asc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.user.count({ where: userWhere }),
    prisma.team.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    prisma.setting.findUnique({ where: { key: BILLING_COLUMNS_SETTING_KEY } }),
  ])
  const billingColumnsValue = billingColumnsSetting?.value ?? JSON.stringify(DEFAULT_BILLING_COLUMNS, null, 2)

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <Card>
        <CardHeader>
          <CardTitle>Users</CardTitle>
          <CardDescription>Admin-only. Team Leaders and Installers must be created here before they can sign in.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form className="flex flex-wrap items-center gap-2" action="/settings">
            <Input name="q" defaultValue={q} placeholder="Search name or email…" className="max-w-xs" />
            <NativeSelect name="role" defaultValue={role ?? ''}>
              <option value="">All roles</option>
              <option value="ADMIN">Admin</option>
              <option value="MANAGER">Manager</option>
              <option value="TEAM_LEADER">Team Leader</option>
              <option value="VIEWER">Viewer</option>
            </NativeSelect>
            <Button type="submit" variant="outline">
              Filter
            </Button>
          </form>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Team</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>{user.name}</TableCell>
                  <TableCell>{user.email}</TableCell>
                  <TableCell>{user.role.replace('_', ' ')}</TableCell>
                  <TableCell>{user.team?.code ?? '—'}</TableCell>
                  <TableCell>
                    <Badge variant={user.isActive ? 'default' : 'secondary'}>
                      {user.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
              {users.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    No users found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          <ListPagination basePath="/settings" searchParams={{ q, role }} page={page} pageSize={PAGE_SIZE} total={userTotal} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Create user</CardTitle>
          <CardDescription>Sets a temporary password — there is no self-service password reset yet.</CardDescription>
        </CardHeader>
        <CardContent>
          <CreateUserForm teams={teams} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Billing Export Columns</CardTitle>
          <CardDescription>Column layout for the bi-weekly billing export — the ISP&apos;s template can change without a code deploy.</CardDescription>
        </CardHeader>
        <CardContent>
          <BillingColumnsForm value={billingColumnsValue} fields={BILLING_EXPORTABLE_FIELDS} />
        </CardContent>
      </Card>
    </div>
  )
}
