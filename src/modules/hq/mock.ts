/** Sample company for the public demo (/c/demo). The types live in ./model. */

import { type Room, type FurnitureItem, type Zone, type ActivityItem } from "./model";

export const rooms: Room[] = [
  { id: "r-meeting", type: "meeting", x: 0, y: 0, w: 540, h: 300 },
  { id: "r-ceo", type: "ceo", code: "A101", x: 540, y: 0, w: 460, h: 300 },
  { id: "r-open", type: "open", x: 0, y: 300, w: 1000, h: 350 },
];

export const furniture: FurnitureItem[] = [
  { id: "f-table", kind: "meetingTable", roomId: "r-meeting", x: 70, y: 150, w: 360, h: 80 },
  { id: "f-ceo", kind: "desk", roomId: "r-ceo", x: 700, y: 140, w: 150, h: 90, memberId: "m1" },
  // Projects (rightmost zone)
  { id: "f-d1", kind: "desk", roomId: "r-open", x: 770, y: 412, w: 195, h: 70, memberId: "m2" },
  { id: "f-d2", kind: "desk", roomId: "r-open", x: 770, y: 527, w: 195, h: 70 },
  // Technology & design
  { id: "f-d3", kind: "desk", roomId: "r-open", x: 525, y: 412, w: 195, h: 70, memberId: "m3" },
  { id: "f-d4", kind: "desk", roomId: "r-open", x: 525, y: 527, w: 195, h: 70, memberId: "m4" },
  // Sales
  { id: "f-d5", kind: "desk", roomId: "r-open", x: 280, y: 412, w: 195, h: 70, memberId: "m5" },
  { id: "f-d6", kind: "desk", roomId: "r-open", x: 280, y: 527, w: 195, h: 70 },
  // Administration (HR + finance)
  { id: "f-d7", kind: "desk", roomId: "r-open", x: 35, y: 412, w: 195, h: 70, memberId: "m6" },
  { id: "f-d8", kind: "desk", roomId: "r-open", x: 35, y: 527, w: 195, h: 70, memberId: "m7" },
];

/** The open workspace split into department sections (physical order, right → left). */
export const zones: Zone[] = [
  { id: "z-projects", roomId: "r-open", departmentId: "d-projects", x: 750, y: 365, w: 235, h: 270 },
  { id: "z-tech", roomId: "r-open", departmentId: "d-tech", x: 505, y: 365, w: 235, h: 270 },
  { id: "z-sales", roomId: "r-open", departmentId: "d-sales", x: 260, y: 365, w: 235, h: 270 },
  { id: "z-admin", roomId: "r-open", departmentId: "d-admin", x: 15, y: 365, w: 235, h: 270 },
];

export const activity: ActivityItem[] = [
  { id: "a1", time: "10:42", text: { ar: "أحمد كمال أنجز مهمة «هيكل البيانات»", en: "Ahmed Kamal completed “Data model”" } },
  { id: "a2", time: "10:44", text: { ar: "نور العتيبي حدّثت مشروع العميل X", en: "Nour Al-Otaibi updated Client X project" } },
  { id: "a3", time: "10:46", text: { ar: "خالد منصور اعتمد طلب إجازة", en: "Khaled Mansour approved a leave request" } },
  { id: "a4", time: "10:50", text: { ar: "يوسف علي رفع التقرير المالي", en: "Youssef Ali uploaded the finance report" } },
];