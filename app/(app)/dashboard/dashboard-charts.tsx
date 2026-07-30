'use client'

import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'

const CHART_COLORS = ['var(--color-chart-1)', 'var(--color-chart-2)', 'var(--color-chart-3)', 'var(--color-chart-4)', 'var(--color-chart-5)']

const AXIS_STYLE = { fontSize: 12, fill: 'var(--color-muted-foreground)' }
const TOOLTIP_STYLE = { backgroundColor: 'var(--color-popover)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12 }

export function JobStatusChart({ data }: { data: { status: string; count: number }[] }) {
  const hasData = data.some((d) => d.count > 0)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Job Status</CardTitle>
        <CardDescription>All jobs, current status</CardDescription>
      </CardHeader>
      <CardContent className="h-64">
        {hasData ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={data} dataKey="count" nameKey="status" innerRadius={50} outerRadius={80} paddingAngle={2}>
                {data.map((entry, i) => (
                  <Cell key={entry.status} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={TOOLTIP_STYLE} />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">No jobs yet.</div>
        )}
      </CardContent>
    </Card>
  )
}

export function InstallationsChart({ data }: { data: { week: string; count: number }[] }) {
  const hasData = data.some((d) => d.count > 0)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Installations Per Week</CardTitle>
        <CardDescription>Completed jobs, last 8 weeks</CardDescription>
      </CardHeader>
      <CardContent className="h-64">
        {hasData ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
              <XAxis dataKey="week" tick={AXIS_STYLE} tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tick={AXIS_STYLE} tickLine={false} axisLine={false} width={28} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Bar dataKey="count" fill="var(--color-chart-2)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">No completed installations yet.</div>
        )}
      </CardContent>
    </Card>
  )
}

export function IncomeChart({ data }: { data: { week: string; amount: number }[] }) {
  const hasData = data.some((d) => d.amount > 0)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Income</CardTitle>
        <CardDescription>Amount billed on completed jobs, last 8 weeks (MMK)</CardDescription>
      </CardHeader>
      <CardContent className="h-64">
        {hasData ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
              <XAxis dataKey="week" tick={AXIS_STYLE} tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tick={AXIS_STYLE} tickLine={false} axisLine={false} width={44} tickFormatter={(v) => v.toLocaleString()} />
              <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value) => Number(value ?? 0).toLocaleString()} />
              <Bar dataKey="amount" fill="var(--color-chart-1)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">No income recorded yet.</div>
        )}
      </CardContent>
    </Card>
  )
}

export function StockByTeamChart({ data }: { data: { team: string; quantity: number }[] }) {
  const hasData = data.some((d) => d.quantity > 0)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Stock by Team</CardTitle>
        <CardDescription>Total units on hand, quantity-tracked materials</CardDescription>
      </CardHeader>
      <CardContent className="h-64">
        {hasData ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" horizontal={false} />
              <XAxis type="number" allowDecimals={false} tick={AXIS_STYLE} tickLine={false} axisLine={false} />
              <YAxis type="category" dataKey="team" tick={AXIS_STYLE} tickLine={false} axisLine={false} width={48} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Bar dataKey="quantity" fill="var(--color-chart-3)" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">No stock recorded yet.</div>
        )}
      </CardContent>
    </Card>
  )
}

export function ComplaintsChart({ data }: { data: { status: string; count: number }[] }) {
  const hasData = data.some((d) => d.count > 0)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Complaints</CardTitle>
        <CardDescription>By status, all time</CardDescription>
      </CardHeader>
      <CardContent className="h-64">
        {hasData ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
              <XAxis dataKey="status" tick={AXIS_STYLE} tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tick={AXIS_STYLE} tickLine={false} axisLine={false} width={28} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Bar dataKey="count" fill="var(--color-chart-4)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">No complaints logged.</div>
        )}
      </CardContent>
    </Card>
  )
}
