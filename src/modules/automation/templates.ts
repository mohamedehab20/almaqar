/** Ready-made automated flows a company can start from (product content, shown to real companies and the demo alike). */

import type { Template } from "./model";

export const templates: Template[] = [
  {
    id: "t1",
    name: { ar: "تهيئة موظف جديد", en: "New employee onboarding" },
    description: { ar: "حساب، مكتب في المقر، ومهام أول أسبوع", en: "Account, a desk in the HQ and first-week tasks" },
    trigger: { ar: "إضافة موظف جديد", en: "A new employee is added" },
    action: { ar: "إنشاء الحساب وتعيين مكتب ومهام أول أسبوع", en: "Create the account, assign a desk and first-week tasks" },
  },
  {
    id: "t2",
    name: { ar: "متابعة الفواتير", en: "Invoice follow-up" },
    description: { ar: "تذكير العميل قبل وبعد ميعاد الاستحقاق", en: "Remind the client before and after the due date" },
    trigger: { ar: "فاتورة قرّب ميعاد استحقاقها", en: "An invoice is close to its due date" },
    action: { ar: "إرسال تذكير للعميل ونسخة للمحاسب", en: "Remind the client and copy the accountant" },
  },
  {
    id: "t3",
    name: { ar: "تصعيد المهام المتأخرة", en: "Overdue task escalation" },
    description: { ar: "إشعار المدير لما مهمة تتأخر", en: "Notify the manager when a task is late" },
    trigger: { ar: "مهمة عدّت موعد تسليمها", en: "A task passes its due date" },
    action: { ar: "إشعار المدير وملخص بالأسباب", en: "Notify the manager with a summary of causes" },
  },
  {
    id: "t4",
    name: { ar: "متابعة العملاء المحتملين", en: "Lead follow-up" },
    description: { ar: "متابعة تلقائية لعميل جديد من المبيعات", en: "Automatic follow-up for new sales leads" },
    trigger: { ar: "تسجيل عميل محتمل جديد", en: "A new lead is registered" },
    action: { ar: "رسالة ترحيب ومهمة متابعة بعد يومين", en: "Welcome message and a follow-up task in 2 days" },
  },
];
