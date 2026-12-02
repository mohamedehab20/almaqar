import { RoomGuard } from "@/modules/permissions/components/room-guard";

/** Closed for members without the room's view permission, and for everyone while the room is marked `soon` (src/lib/rooms.ts). */
export default async function RoomLayout({ children, params }: LayoutProps<"/[locale]/c/[companySlug]/agents">) {
  const { companySlug } = await params;
  return (
    <RoomGuard companySlug={companySlug} room="agents">
      {children}
    </RoomGuard>
  );
}
