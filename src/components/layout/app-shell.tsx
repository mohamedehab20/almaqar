"use client";

import { useState } from "react";
import { TimeZoneProvider } from "@/lib/time-zone";
import type { PresenceStatus } from "@/modules/company/model";
import { DEFAULT_WORK_SETTINGS } from "@/modules/hours/calc";
import { AppSidebar } from "./app-sidebar";
import { AppTopbar } from "./app-topbar";
import { GuestBanner } from "./guest-banner";
import type { RoomAccess } from "./app-sidebar";
import { TabContent, TabsProvider } from "./tabs/provider";
import { TabStrip } from "./tabs/tab-strip";

type AppShellProps = {
  companySlug: string;
  userName: string;
  /** A real signed-in session (not the public demo): shows the sign-out button */
  signedIn?: boolean;
  /** The caller's member id: their tabs are kept apart from anyone else's in this browser (the demo: none) */
  memberId?: string;
  /** The caller's own presence in this company, to change from the sidebar (the demo: none) */
  presence?: { companyId: string; status: PresenceStatus };
  /** Rooms the member may open (null: the demo, everything open) */
  access?: RoomAccess;
  /** The company's time zone for dates on screen (the demo: the default) */
  timeZone?: string;
  children: React.ReactNode;
};

/** Signed-in layout: dark sidebar on the start side (a drawer on small screens), top bar, page content. */
export function AppShell({ companySlug, userName, signedIn = false, memberId, presence, access = null, timeZone = DEFAULT_WORK_SETTINGS.timeZone, children }: AppShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <TabsProvider companySlug={companySlug} memberId={memberId} access={access}>
      <div className="flex h-dvh overflow-hidden bg-surface-container">
        <aside className="hidden w-72 shrink-0 lg:block">
          <AppSidebar companySlug={companySlug} access={access} presence={presence} />
        </aside>

        {menuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <button
              type="button"
              aria-hidden
              tabIndex={-1}
              className="absolute inset-0 bg-black/40"
              onClick={() => setMenuOpen(false)}
            />
            <aside className="absolute inset-y-0 start-0 w-72 max-w-[85vw] shadow-ambient-lg">
              <AppSidebar companySlug={companySlug} access={access} presence={presence} onClose={() => setMenuOpen(false)} />
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          {/* The public demo (not signed in): make clear nothing is saved */}
          {!signedIn && <GuestBanner />}
          <AppTopbar companySlug={companySlug} userName={userName} signedIn={signedIn} onMenu={() => setMenuOpen(true)} />
          <TabStrip />
          <TabContent>
            <TimeZoneProvider timeZone={timeZone}>{children}</TimeZoneProvider>
          </TabContent>
        </div>
      </div>
    </TabsProvider>
  );
}
