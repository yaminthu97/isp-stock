import type { Role } from '@/generated/prisma/enums'
import {
  LayoutDashboard,
  Package,
  ArrowRightLeft,
  Users,
  ClipboardList,
  ScanBarcode,
  Receipt,
  BarChart3,
  Upload,
  Settings,
  Wrench,
} from 'lucide-react'

export type NavItem = {
  title: string
  href: string
  icon: typeof LayoutDashboard
  roles?: Role[] // omit to allow every authenticated role
}

export const navItems: NavItem[] = [
  { title: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { title: 'Materials', href: '/materials', icon: Package },
  { title: 'Stock', href: '/stock', icon: ArrowRightLeft },
  { title: 'Teams', href: '/teams', icon: Users },
  { title: 'Jobs', href: '/jobs', icon: ClipboardList },
  { title: 'Complaints', href: '/complaints', icon: Wrench },
  { title: 'Serials', href: '/serials', icon: ScanBarcode },
  { title: 'Billing', href: '/billing', icon: Receipt },
  { title: 'Reports', href: '/reports', icon: BarChart3 },
  { title: 'Imports', href: '/imports', icon: Upload },
  { title: 'Settings', href: '/settings', icon: Settings, roles: ['ADMIN'] },
]
