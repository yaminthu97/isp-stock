import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card'
import { prisma } from '@/lib/prisma'
import { requireUser } from '@/lib/dal'
import { JobStatusChart, InstallationsChart, IncomeChart, StockByTeamChart, ComplaintsChart } from './dashboard-charts'

const JOB_STATUSES = ['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']
const COMPLAINT_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']
const INSTALLATION_WEEKS = 8

function startOfWeek(date: Date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - d.getDay())
  return d
}

function weekLabel(date: Date) {
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export default async function DashboardPage() {
  const user = await requireUser()
  const teamScope = user.role === 'TEAM_LEADER' ? user.teamId : undefined

  const rangeStart = startOfWeek(new Date())
  rangeStart.setDate(rangeStart.getDate() - (INSTALLATION_WEEKS - 1) * 7)

  const [
    teamCount,
    materialCount,
    userCount,
    jobCount,
    teams,
    jobStatusGroups,
    recentCompletedJobs,
    stockGroups,
    complaintGroups,
  ] = await Promise.all([
    prisma.team.count({ where: { isActive: true } }),
    prisma.material.count({ where: { isActive: true } }),
    prisma.user.count({ where: { isActive: true } }),
    prisma.job.count({ where: teamScope ? { assignedTeamId: teamScope } : undefined }),
    prisma.team.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    prisma.job.groupBy({ by: ['status'], where: teamScope ? { assignedTeamId: teamScope } : undefined, _count: true }),
    prisma.job.findMany({
      where: { status: 'COMPLETED', activationDate: { gte: rangeStart }, ...(teamScope ? { assignedTeamId: teamScope } : {}) },
      select: { activationDate: true, amount: true },
    }),
    prisma.stockBalance.groupBy({
      by: ['teamId'],
      where: { locationType: 'TEAM', ...(teamScope ? { teamId: teamScope } : {}) },
      _sum: { quantity: true },
    }),
    prisma.complaint.groupBy({ by: ['status'], where: teamScope ? { job: { assignedTeamId: teamScope } } : undefined, _count: true }),
  ])

  const tiles = [
    { label: 'Active Teams', value: teamCount },
    { label: 'Materials Tracked', value: materialCount },
    { label: 'Active Users', value: userCount },
    { label: teamScope ? 'Your Jobs' : 'Jobs', value: jobCount },
  ]

  const jobStatusData = JOB_STATUSES.map((status) => ({
    status: status.replaceAll('_', ' '),
    count: jobStatusGroups.find((g) => g.status === status)?._count ?? 0,
  })).filter((d) => d.count > 0)

  const weekBuckets = new Map<string, number>()
  const incomeBuckets = new Map<string, number>()
  for (let i = 0; i < INSTALLATION_WEEKS; i++) {
    const weekStart = new Date(rangeStart)
    weekStart.setDate(weekStart.getDate() + i * 7)
    weekBuckets.set(weekLabel(weekStart), 0)
    incomeBuckets.set(weekLabel(weekStart), 0)
  }
  for (const job of recentCompletedJobs) {
    if (!job.activationDate) continue
    const label = weekLabel(startOfWeek(job.activationDate))
    if (weekBuckets.has(label)) {
      weekBuckets.set(label, (weekBuckets.get(label) ?? 0) + 1)
      incomeBuckets.set(label, (incomeBuckets.get(label) ?? 0) + (job.amount ?? 0))
    }
  }
  const installationsData = [...weekBuckets.entries()].map(([week, count]) => ({ week, count }))
  const incomeData = [...incomeBuckets.entries()].map(([week, amount]) => ({ week, amount }))

  const stockByTeamData = teams
    .filter((t) => !teamScope || t.id === teamScope)
    .map((t) => ({ team: t.code, quantity: stockGroups.find((g) => g.teamId === t.id)?._sum.quantity ?? 0 }))

  const complaintsData = COMPLAINT_STATUSES.map((status) => ({
    status: status.replaceAll('_', ' '),
    count: complaintGroups.find((g) => g.status === status)?._count ?? 0,
  }))

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Welcome, {user.name}</h1>
        <p className="text-sm text-muted-foreground">
          Signed in as {user.role.replace('_', ' ')}
          {user.teamId ? ' · scoped to your team' : ''}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((tile) => (
          <Card key={tile.label}>
            <CardHeader className="pb-2">
              <CardDescription>{tile.label}</CardDescription>
              <CardTitle className="text-3xl">{tile.value}</CardTitle>
            </CardHeader>
            <CardContent />
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <IncomeChart data={incomeData} />
        <InstallationsChart data={installationsData} />
        <JobStatusChart data={jobStatusData} />
        <StockByTeamChart data={stockByTeamData} />
        <ComplaintsChart data={complaintsData} />
      </div>
    </div>
  )
}
