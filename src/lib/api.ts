import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from './supabase';
import { removeGiftImage } from './images';
import type { Gift, GiftInput, Member, Profile, Reservation, Room } from './types';

const unwrap = <T,>({ data, error }: { data: unknown; error: unknown }): T => {
  if (error) throw error;
  return data as T;
};

export const keys = {
  profile: (id: string) => ['profile', id] as const,
  profiles: ['profiles'] as const,
  rooms: ['rooms'] as const,
  room: (id: string) => ['room', id] as const,
  gifts: (roomId: string) => ['gifts', roomId] as const,
  reservations: (roomId: string) => ['reservations', roomId] as const,
  myReservations: ['my-reservations'] as const,
  myGiftCounts: ['my-gift-counts'] as const,
};

/** Rafraîchissement automatique des réservations (la table n'est volontairement pas diffusée en temps réel). */
export const RESERVATION_POLL_MS = 8_000;

// ---------------------------------------------------------------------------
// Profils
// ---------------------------------------------------------------------------

export function useProfile(id: string | null) {
  return useQuery({
    queryKey: keys.profile(id ?? ''),
    enabled: !!id,
    queryFn: async () => unwrap<Profile>(await supabase.from('profiles').select('id, display_name, avatar_color').eq('id', id!).single()),
  });
}

/** Mon profil + celui de toutes les personnes avec qui je partage un salon. */
export function useProfiles() {
  return useQuery({
    queryKey: keys.profiles,
    queryFn: async () => {
      const rows = unwrap<Profile[]>(await supabase.from('profiles').select('id, display_name, avatar_color'));
      return Object.fromEntries(rows.map((p) => [p.id, p])) as Record<string, Profile>;
    },
  });
}

export function useUpdateProfile(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<Pick<Profile, 'display_name' | 'avatar_color'>>) =>
      unwrap(await supabase.from('profiles').update(patch).eq('id', id).select().single()),
    onSuccess: () => qc.invalidateQueries(),
  });
}

// ---------------------------------------------------------------------------
// Salons
// ---------------------------------------------------------------------------

export interface RoomSummary extends Room {
  member_count: number;
  members: Profile[];
}

export function useMyRooms() {
  return useQuery({
    queryKey: keys.rooms,
    queryFn: async () => {
      const rows = unwrap<(Room & { room_members: { joined_at: string; profiles: Profile }[] })[]>(
        await supabase
          .from('rooms')
          .select('id, name, emoji, event_date, owner_id, invite_code, created_at, room_members(joined_at, profiles(id, display_name, avatar_color))')
          .order('created_at', { ascending: false }),
      );
      return rows.map(({ room_members, ...r }): RoomSummary => ({
        ...r,
        member_count: room_members.length,
        members: [...room_members].sort((a, b) => a.joined_at.localeCompare(b.joined_at)).map((m) => m.profiles),
      }));
    },
  });
}

export function useMyGiftCounts(userId: string) {
  return useQuery({
    queryKey: keys.myGiftCounts,
    queryFn: async () => {
      const rows = unwrap<{ room_id: string }[]>(await supabase.from('gifts').select('room_id').eq('owner_id', userId));
      const counts: Record<string, number> = {};
      for (const r of rows) counts[r.room_id] = (counts[r.room_id] ?? 0) + 1;
      return counts;
    },
  });
}

export interface RoomDetail extends Room {
  members: Member[];
}

export function useRoom(roomId: string) {
  return useQuery({
    queryKey: keys.room(roomId),
    refetchInterval: 30_000,
    queryFn: async () => {
      const row = unwrap<(Room & { room_members: { user_id: string; joined_at: string; profiles: Profile }[] }) | null>(
        await supabase
          .from('rooms')
          .select('id, name, emoji, event_date, owner_id, invite_code, created_at, room_members(user_id, joined_at, profiles(id, display_name, avatar_color))')
          .eq('id', roomId)
          .maybeSingle(),
      );
      if (!row) return null; // salon inexistant OU je n'en suis pas membre : même réponse
      const { room_members, ...room } = row;
      return {
        ...room,
        members: room_members
          .map((m) => ({ user_id: m.user_id, joined_at: m.joined_at, profile: m.profiles }))
          .sort((a, b) => a.joined_at.localeCompare(b.joined_at)),
      } satisfies RoomDetail;
    },
  });
}

function useInvalidateRooms() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: keys.rooms });
    qc.invalidateQueries({ queryKey: keys.myGiftCounts });
    qc.invalidateQueries({ queryKey: keys.profiles });
    qc.invalidateQueries({ queryKey: keys.myReservations });
  };
}

export function useCreateRoom() {
  const invalidate = useInvalidateRooms();
  return useMutation({
    mutationFn: async (v: { name: string; emoji: string; event_date: string | null }) =>
      unwrap<Room>(await supabase.rpc('create_room', { p_name: v.name, p_emoji: v.emoji, p_event_date: v.event_date })),
    onSuccess: invalidate,
  });
}

export function useJoinRoom() {
  const invalidate = useInvalidateRooms();
  return useMutation({
    mutationFn: async (code: string) => unwrap<string>(await supabase.rpc('join_room', { p_code: code })),
    onSuccess: invalidate,
  });
}

export interface InvitePreview {
  room_id: string;
  name: string;
  emoji: string;
  member_count: number;
  owner_name: string;
  already_member: boolean;
}

export function useInvitePreview(code: string) {
  return useQuery({
    queryKey: ['invite', code],
    retry: false,
    queryFn: async () => {
      const rows = unwrap<InvitePreview[]>(await supabase.rpc('preview_invite', { p_code: code }));
      return rows[0] ?? null;
    },
  });
}

export function useUpdateRoom(roomId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<Pick<Room, 'name' | 'emoji' | 'event_date'>>) =>
      unwrap(await supabase.from('rooms').update(patch).eq('id', roomId).select().single()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.room(roomId) });
      qc.invalidateQueries({ queryKey: keys.rooms });
    },
  });
}

export function useRoomAction<V>(roomId: string, fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient();
  const invalidate = useInvalidateRooms();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.room(roomId) });
      qc.invalidateQueries({ queryKey: keys.gifts(roomId) });
      qc.invalidateQueries({ queryKey: keys.reservations(roomId) });
      invalidate();
    },
  });
}

export const roomRpc = {
  regenerate: async (roomId: string) => unwrap<string>(await supabase.rpc('regenerate_invite_code', { p_room: roomId })),
  leave: async (roomId: string) => unwrap(await supabase.rpc('leave_room', { p_room: roomId })),
  remove: async (roomId: string, userId: string) => unwrap(await supabase.rpc('remove_member', { p_room: roomId, p_user: userId })),
  transfer: async (roomId: string, userId: string) => unwrap(await supabase.rpc('transfer_room', { p_room: roomId, p_user: userId })),
  remove_room: async (roomId: string) => {
    const rows = unwrap<unknown[]>(await supabase.from('rooms').delete().eq('id', roomId).select('id'));
    if (!rows.length) throw new Error('Seul le créateur du salon peut le supprimer');
  },
};

// ---------------------------------------------------------------------------
// Cadeaux
// ---------------------------------------------------------------------------

export function useRoomGifts(roomId: string) {
  return useQuery({
    queryKey: keys.gifts(roomId),
    refetchInterval: 20_000,
    queryFn: async () =>
      unwrap<Gift[]>(
        await supabase.from('gifts').select('*').eq('room_id', roomId).order('position').order('created_at'),
      ).map((g) => ({ ...g, price: g.price == null ? null : Number(g.price) })),
  });
}

function useInvalidateGifts(roomId: string) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: keys.gifts(roomId) });
    qc.invalidateQueries({ queryKey: keys.myGiftCounts });
  };
}

export function useAddGift(roomId: string, userId: string) {
  const invalidate = useInvalidateGifts(roomId);
  return useMutation({
    mutationFn: async (input: GiftInput) =>
      unwrap<Gift>(await supabase.from('gifts').insert({ ...input, room_id: roomId, owner_id: userId }).select().single()),
    onSuccess: invalidate,
  });
}

export function useUpdateGift(roomId: string) {
  const invalidate = useInvalidateGifts(roomId);
  return useMutation({
    mutationFn: async ({ id, input, previousImage }: { id: string; input: Partial<GiftInput>; previousImage?: string | null }) => {
      const g = unwrap<Gift>(await supabase.from('gifts').update(input).eq('id', id).select().single());
      if (previousImage && previousImage !== g.image_path) await removeGiftImage(previousImage);
      return g;
    },
    onSuccess: invalidate,
  });
}

export function useDeleteGift(roomId: string) {
  const invalidate = useInvalidateGifts(roomId);
  return useMutation({
    mutationFn: async (gift: Gift) => {
      unwrap(await supabase.from('gifts').delete().eq('id', gift.id));
      await removeGiftImage(gift.image_path);
    },
    onSuccess: invalidate,
  });
}

export function useReorderGifts(roomId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => unwrap(await supabase.rpc('reorder_my_gifts', { p_room: roomId, p_ids: ids })),
    onMutate: async (ids) => {
      await qc.cancelQueries({ queryKey: keys.gifts(roomId) });
      const prev = qc.getQueryData<Gift[]>(keys.gifts(roomId));
      if (prev) {
        const pos = new Map(ids.map((id, i) => [id, i + 1]));
        qc.setQueryData<Gift[]>(keys.gifts(roomId), prev.map((g) => (pos.has(g.id) ? { ...g, position: pos.get(g.id)! } : g)));
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(keys.gifts(roomId), ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.gifts(roomId) }),
  });
}

// ---------------------------------------------------------------------------
// Réservations — la base ne renvoie JAMAIS celles qui concernent mes propres cadeaux
// ---------------------------------------------------------------------------

export function useRoomReservations(roomId: string) {
  return useQuery({
    queryKey: keys.reservations(roomId),
    refetchInterval: RESERVATION_POLL_MS,
    staleTime: 4_000,
    queryFn: async () => {
      const rows = unwrap<Reservation[]>(
        await supabase.from('reservations').select('gift_id, room_id, gift_owner_id, reserver_id, status, updated_at').eq('room_id', roomId),
      );
      return Object.fromEntries(rows.map((r) => [r.gift_id, r])) as Record<string, Reservation>;
    },
  });
}

export interface MyReservation extends Reservation {
  gift: Gift;
}

export function useMyReservations(userId: string) {
  return useQuery({
    queryKey: keys.myReservations,
    refetchInterval: 30_000,
    queryFn: async () =>
      unwrap<(Reservation & { gifts: Gift })[]>(
        await supabase
          .from('reservations')
          .select('gift_id, room_id, gift_owner_id, reserver_id, status, updated_at, gifts(*)')
          .eq('reserver_id', userId)
          .order('updated_at', { ascending: false }),
      ).map(({ gifts, ...r }): MyReservation => ({ ...r, gift: { ...gifts, price: gifts.price == null ? null : Number(gifts.price) } })),
  });
}

export function useReservationAction(roomId: string, userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { giftId: string; action: 'reserve' | 'purchase' | 'unpurchase' | 'cancel' }) => {
      switch (v.action) {
        case 'reserve':
          return unwrap(await supabase.rpc('reserve_gift', { p_gift: v.giftId }));
        case 'purchase':
          return unwrap(await supabase.rpc('set_reservation_status', { p_gift: v.giftId, p_status: 'purchased' }));
        case 'unpurchase':
          return unwrap(await supabase.rpc('set_reservation_status', { p_gift: v.giftId, p_status: 'reserved' }));
        case 'cancel':
          return unwrap(await supabase.rpc('cancel_reservation', { p_gift: v.giftId }));
      }
    },
    onSuccess: (_d, v) => {
      // Mise à jour immédiate de l'affichage, confirmée par le rafraîchissement suivant
      qc.setQueryData<Record<string, Reservation>>(keys.reservations(roomId), (prev) => {
        if (!prev) return prev;
        const next = { ...prev };
        if (v.action === 'cancel') delete next[v.giftId];
        else {
          const gift = qc.getQueryData<Gift[]>(keys.gifts(roomId))?.find((g) => g.id === v.giftId);
          next[v.giftId] = {
            gift_id: v.giftId,
            room_id: roomId,
            gift_owner_id: gift?.owner_id ?? prev[v.giftId]?.gift_owner_id ?? '',
            reserver_id: userId,
            status: v.action === 'purchase' ? 'purchased' : 'reserved',
            updated_at: new Date().toISOString(),
          };
        }
        return next;
      });
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: keys.reservations(roomId) });
      qc.invalidateQueries({ queryKey: keys.myReservations });
    },
  });
}
