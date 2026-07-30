'use client'

import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from '@/components/ui/dialog'

type HistoryEntry = {
  id: string
  type: string
  quantity: number
  occurredAt: Date
  fromLocationType: string
  toLocationType: string
  fromTeam: { code: string } | null
  toTeam: { code: string } | null
  performedBy: { name: string }
  note: string | null
}

function locationLabel(locationType: string, teamCode: string | undefined) {
  if (locationType === 'COMPANY') return 'Company'
  if (locationType === 'WRITEOFF') return 'Write-off'
  return teamCode ?? 'Team'
}

export function SerialHistoryDialog({
  serialNumber,
  history,
  trigger,
}: {
  serialNumber: string
  history: HistoryEntry[]
  trigger: React.ReactElement
}) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-mono">{serialNumber}</DialogTitle>
          <DialogDescription>Full movement history, oldest first.</DialogDescription>
        </DialogHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>From</TableHead>
              <TableHead>To</TableHead>
              <TableHead>By</TableHead>
              <TableHead>Note</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {history.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell className="whitespace-nowrap text-sm">{new Date(entry.occurredAt).toLocaleString()}</TableCell>
                <TableCell>
                  <Badge variant="secondary">{entry.type.replaceAll('_', ' ')}</Badge>
                </TableCell>
                <TableCell>{locationLabel(entry.fromLocationType, entry.fromTeam?.code)}</TableCell>
                <TableCell>{locationLabel(entry.toLocationType, entry.toTeam?.code)}</TableCell>
                <TableCell>{entry.performedBy.name}</TableCell>
                <TableCell className="text-muted-foreground">{entry.note ?? '—'}</TableCell>
              </TableRow>
            ))}
            {history.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
                  No history yet.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </DialogContent>
    </Dialog>
  )
}
