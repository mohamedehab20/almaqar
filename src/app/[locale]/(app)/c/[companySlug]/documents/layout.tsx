import { RoomGuard } from "@/modules/permissions/components/room-guard";

/** «إدارة المستندات» is a page of HR (src/lib/rooms.ts: partOf "hr"): it follows hr.view. */
export default async function RoomLayout({ children, params }: LayoutProps<"/[locale]/c/[companySlug]/documents">) {
  const { companySlug } = await params;
  return (
    <RoomGuard companySlug={companySlug} room="hr">
      {children}
    </RoomGuard>
  );
}
