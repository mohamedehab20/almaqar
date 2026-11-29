/** Sample «إدارة الأقسام» for the public demo: the demo team, its departments with managers, every room on. */
import { departments, members } from "@/modules/company/mock";
import { ROOMS } from "./rooms";
import type { DepartmentsData } from "./service";

const roomManagers: Record<string, string> = { hr: "m6", operations: "m2", automation: "m3", marketing: "m5", meetings: "m1" };
const departmentManagers: Record<string, string> = { "d-exec": "m1", "d-projects": "m2", "d-tech": "m3", "d-sales": "m5", "d-admin": "m6" };

export function demoDepartmentsData(): DepartmentsData {
  return {
    canRooms: true,
    canDepartments: true,
    rooms: ROOMS.map((r) => ({ key: r.key, soon: r.soon, locked: "locked" in r && r.locked, enabled: !r.soon, managerId: roomManagers[r.key] ?? null })),
    departments: departments.map((d) => ({
      ...d,
      active: true,
      managerId: departmentManagers[d.id] ?? null,
      memberCount: members.filter((m) => m.departmentId === d.id).length,
    })),
    members: members.map((m) => ({ id: m.id, name: m.name, title: m.title, departmentId: m.departmentId })),
  };
}
