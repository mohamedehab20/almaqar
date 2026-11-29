/** academy: the domain types, constants and small rules. The service, the screens and the demo data all use these. */
export type { Localized } from "@/lib/localized";
import type { Localized } from "@/lib/localized";

export type Track = "owner" | "employee" | "client";

export type Level = "beginner" | "intermediate" | "advanced";

export type Lesson = { id: string; title: Localized; minutes: number };

export type Course = {
  id: string;
  track: Track;
  level: Level;
  title: Localized;
  description: Localized;
  lessons: Lesson[];
};

export type Guide = { id: string; title: Localized; description: Localized; href: string };

export const courseMinutes = (course: Course) => course.lessons.reduce((sum, l) => sum + l.minutes, 0);
