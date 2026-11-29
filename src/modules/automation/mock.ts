/**
 * Demo data for the Automation page: automated flows (trigger → condition → action) and templates.
 */

import { type AutomationFlow } from "./model";

export const automationStats = {
  automationRate: 94.8,
  perWeek: 1420,
  hoursSaved: 312,
};

export const flows: AutomationFlow[] = [
  {
    id: "f1",
    name: { ar: "تصعيد الموافقات المتأخرة", en: "Escalate late approvals" },
    trigger: { ar: "طلب موافقة عدّى عليه ٢٤ ساعة", en: "An approval waits 24 hours" },
    condition: { ar: "الأولوية عالية", en: "Priority is high" },
    action: { ar: "تذكير بالجوال والبريد + تصعيد لمدير الإدارة", en: "SMS + email reminder and escalate to the department head" },
    runs: 128,
    lastRun: { ar: "من ساعة", en: "1 hour ago" },
    enabled: true,
  },
  {
    id: "f2",
    name: { ar: "اعتماد العقود الكبيرة", en: "Large contract approval" },
    trigger: { ar: "إنشاء عقد جديد", en: "A new contract is created" },
    condition: { ar: "القيمة أكبر من 50,000 ر.س", en: "Value above SAR 50,000" },
    action: { ar: "تحويل تلقائي لموافقة المالك", en: "Route to the owner for approval" },
    runs: 42,
    lastRun: { ar: "النهارده ٩:٤٠ ص", en: "Today 9:40 AM" },
    enabled: true,
  },
  {
    id: "f3",
    name: { ar: "تحديث رصيد الإجازات", en: "Update leave balance" },
    trigger: { ar: "اعتماد طلب إجازة", en: "A leave request is approved" },
    action: { ar: "خصم من الرصيد وتحديث جدول المناوبات", en: "Deduct the balance and update the shift schedule" },
    runs: 87,
    lastRun: { ar: "أمس", en: "Yesterday" },
    enabled: true,
  },
  {
    id: "f4",
    name: { ar: "مزامنة الحضور الذكية", en: "Smart attendance sync" },
    trigger: { ar: "كل يوم ١١:٥٩ م", en: "Every day at 11:59 PM" },
    action: { ar: "سحب سجلات البصمة وتحديث الحضور", en: "Pull fingerprint logs and update attendance" },
    runs: 310,
    lastRun: { ar: "أمس ١١:٥٩ م", en: "Yesterday 11:59 PM" },
    enabled: true,
  },
  {
    id: "f5",
    name: { ar: "ملخص الإدارة اليومي", en: "Daily management brief" },
    trigger: { ar: "كل يوم ٨:٠٠ ص", en: "Every day at 8:00 AM" },
    action: { ar: "إرسال ملخص يومي بالذكاء الاصطناعي للمالك", en: "Send an AI daily brief to the owner" },
    runs: 64,
    lastRun: { ar: "من أسبوع", en: "A week ago" },
    enabled: false,
  },
];

