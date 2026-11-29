import type { Ctx } from "@/server/context";
import { listDepartments, listMembers } from "@/modules/company/service";
import { listRoles } from "@/modules/permissions/service";

/** «إدارة الموظفين» in one transaction: the team, the departments and the roles to assign. */
export async function getEmployeesRoom(ctx: Ctx, companyId: string) {
  const [employees, departments, roles] = await Promise.all([listMembers(ctx, companyId), listDepartments(ctx, companyId), listRoles(ctx, companyId)]);
  return { employees, departments, roles };
}
