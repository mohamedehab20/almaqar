/** Sample «إدارة الأقسام» for the public demo: the demo team, its departments with managers, every room on. */
import { departments, members } from "@/modules/company/mock";
import { isClosed, isLocked, SWITCHABLE_ROOMS } from "@/lib/rooms";
import type { DepartmentsData } from "./service";

const roomManagers: Record<string, string> = { hr: "m6", operations: "m2", automation: "m3", marketing: "m5", meetings: "m1" };
const departmentManagers: Record<string, string> = { "d-exec": "m1", "d-projects": "m2", "d-tech": "m3", "d-sales": "m5", "d-admin": "m6" };

export function demoDepartmentsData(): DepartmentsData {
  return {
    canRooms: true,
    canDepartments: true,
    rooms: SWITCHABLE_ROOMS.map((key) => ({ key, soon: isClosed(key), locked: isLocked(key), enabled: !isClosed(key), managerId: roomManagers[key] ?? null })),
    departments: departments.map((d) => ({
      ...d,
      active: true,
      managerId: departmentManagers[d.id] ?? null,
      memberCount: members.filter((m) => m.departmentId === d.id).length,
    })),
    members: members.map((m) => ({ id: m.id, name: m.name, title: m.title, departmentId: m.departmentId })),
  };
}
