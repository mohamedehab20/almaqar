import {
  Archive,
  Banknote,
  BriefcaseBusiness,
  ChartColumn,
  CircleCheck,
  Contact,
  DoorOpen,
  FileText,
  Handshake,
  Megaphone,
  ShieldCheck,
  TrendingUp,
  Workflow,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { NavKey } from "@/lib/rooms";

/** The icon of every room in src/lib/rooms.ts (a new room without an icon does not compile). */
export const ROOM_ICONS: Record<NavKey, LucideIcon> = {
  hr: Contact,
  documents: FileText,
  clients: Handshake,
  operations: Workflow,
  automation: Zap,
  accounts: Banknote,
  sales: TrendingUp,
  marketing: Megaphone,
  analytics: ChartColumn,
  agents: BriefcaseBusiness,
  archive: Archive,
  meetings: DoorOpen,
  tasks: CircleCheck,
  permissions: ShieldCheck,
};
