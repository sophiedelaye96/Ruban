import { useEffect, useMemo, useRef } from 'react';
import { Link, Outlet, useOutletContext, useParams } from 'react-router';
import { useMe } from '../../lib/auth';
import { useRoom, useRoomGifts, useRoomReservations, type RoomDetail } from '../../lib/api';
import { useToast } from '../../lib/toast';
import type { Gift, Profile, Reservation } from '../../lib/types';
import { Empty, Spinner, TopBar } from '../../components/ui';

export interface RoomCtx {
  room: RoomDetail;
  me: string;
  profiles: Record<string, Profile>;
  isOwner: boolean;
}

export const useRoomCtx = () => useOutletContext<RoomCtx>();

/**
 * Notifications discrètes pour les membres qui consultent les listes des autres.
 * Elles reposent uniquement sur les réservations renvoyées par la base, qui
 * n'inclut JAMAIS celles des cadeaux de l'utilisateur : le destinataire d'un
 * cadeau ne peut donc pas être notifié, par construction.
 */
function useReservationNotifications(roomId: string, me: string, profiles: Record<string, Profile>) {
  const { data: reservations } = useRoomReservations(roomId);
  const { data: gifts } = useRoomGifts(roomId);
  const toast = useToast();
  const prev = useRef<Record<string, Reservation> | null>(null);

  useEffect(() => {
    if (!reservations || !gifts) return;
    const before = prev.current;
    prev.current = reservations;
    if (!before) return;
    const byId = new Map<string, Gift>(gifts.map((g) => [g.id, g]));
    const messages: string[] = [];
    for (const id of new Set([...Object.keys(before), ...Object.keys(reservations)])) {
      const a = before[id];
      const b = reservations[id];
      const gift = byId.get(id);
      if (!gift || gift.owner_id === me) continue; // garde-fou supplémentaire
      if ((a && a.reserver_id === me) || (b && b.reserver_id === me)) continue; // mes propres actions
      const forWhom = profiles[gift.owner_id]?.display_name ?? '';
      const who = (r: Reservation) => profiles[r.reserver_id]?.display_name ?? 'Quelqu\'un';
      if (!a && b) messages.push(`🎁 ${who(b)} a réservé « ${gift.title} » pour ${forWhom}`);
      else if (a && !b) messages.push(`✨ « ${gift.title} » (${forWhom}) est de nouveau disponible`);
      else if (a && b && a.status !== b.status && b.status === 'purchased') messages.push(`✅ ${who(b)} a acheté « ${gift.title} » pour ${forWhom}`);
    }
    if (messages.length > 3) toast(`${messages.length} changements dans les réservations du salon`);
    else messages.forEach((m) => toast(m));
  }, [reservations, gifts, me, profiles, toast]);
}

function RoomNotifications({ roomId, me, profiles }: { roomId: string; me: string; profiles: Record<string, Profile> }) {
  useReservationNotifications(roomId, me, profiles);
  return null;
}

export function RoomLayout() {
  const { roomId = '' } = useParams();
  const me = useMe();
  const { data: room, isLoading, error } = useRoom(roomId);
  const profiles = useMemo(
    () => Object.fromEntries((room?.members ?? []).map((m) => [m.user_id, m.profile])) as Record<string, Profile>,
    [room],
  );

  if (isLoading) return <Spinner />;
  if (!room || error) {
    return (
      <>
        <TopBar back="/" />
        <main className="container page">
          <Empty icon="🔒" title="Salon introuvable">
            <p className="muted">Ce salon n'existe pas, a été supprimé, ou vous n'en faites pas partie. Pour y accéder, demandez un code d'invitation.</p>
            <Link to="/" className="btn btn--primary">Mes salons</Link>
          </Empty>
        </main>
      </>
    );
  }
  const ctx: RoomCtx = { room, me, profiles, isOwner: room.owner_id === me };
  return (
    <>
      <RoomNotifications roomId={room.id} me={me} profiles={profiles} />
      <Outlet context={ctx} />
    </>
  );
}
