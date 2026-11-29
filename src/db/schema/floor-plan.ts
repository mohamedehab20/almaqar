/** Floor plan. */
import { numeric, pgTable, text, uuid, index } from "drizzle-orm/pg-core";
import { companyId, id } from "./columns";
import { departments, members } from "./company";
import { furnitureKind, roomType } from "./enums";

export const rooms = pgTable("rooms", {
  id: id(),
  companyId: companyId(),
  type: roomType("type").notNull(),
  code: text("code"),
  x: numeric("x", { mode: "number" }).notNull(),
  y: numeric("y", { mode: "number" }).notNull(),
  w: numeric("w", { mode: "number" }).notNull(),
  h: numeric("h", { mode: "number" }).notNull(),
}, (t) => [index("rooms_company_id_idx").on(t.companyId)]);



export const furniture = pgTable("furniture", {
  id: id(),
  companyId: companyId(),
  roomId: uuid("room_id")
    .notNull()
    .references(() => rooms.id, { onDelete: "cascade" }),
  kind: furnitureKind("kind").notNull(),
  memberId: uuid("member_id").references(() => members.id, { onDelete: "set null" }),
  x: numeric("x", { mode: "number" }).notNull(),
  y: numeric("y", { mode: "number" }).notNull(),
  w: numeric("w", { mode: "number" }).notNull(),
  h: numeric("h", { mode: "number" }).notNull(),
}, (t) => [index("furniture_company_id_idx").on(t.companyId), index("furniture_room_id_idx").on(t.roomId), index("furniture_member_id_idx").on(t.memberId)]);



export const zones = pgTable("zones", {
  id: id(),
  companyId: companyId(),
  roomId: uuid("room_id")
    .notNull()
    .references(() => rooms.id, { onDelete: "cascade" }),
  departmentId: uuid("department_id")
    .notNull()
    .references(() => departments.id, { onDelete: "cascade" }),
  x: numeric("x", { mode: "number" }).notNull(),
  y: numeric("y", { mode: "number" }).notNull(),
  w: numeric("w", { mode: "number" }).notNull(),
  h: numeric("h", { mode: "number" }).notNull(),
}, (t) => [index("zones_company_id_idx").on(t.companyId), index("zones_room_id_idx").on(t.roomId), index("zones_department_id_idx").on(t.departmentId)]);
