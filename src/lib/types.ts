export type AvatarColor = 'corail' | 'sauge' | 'prune' | 'ocre' | 'ciel' | 'rose' | 'sapin' | 'sable';

export interface Profile {
  id: string;
  display_name: string;
  avatar_color: AvatarColor;
}

export interface Room {
  id: string;
  name: string;
  emoji: string;
  event_date: string | null;
  owner_id: string;
  invite_code: string;
  created_at: string;
}

export interface Member {
  user_id: string;
  joined_at: string;
  profile: Profile;
}

export interface Gift {
  id: string;
  room_id: string;
  owner_id: string;
  title: string;
  description: string | null;
  url: string | null;
  image_path: string | null;
  price: number | null;
  category: string | null;
  details: string | null;
  preferences: string | null;
  notes: string | null;
  priority: 1 | 2 | 3 | null;
  position: number;
  created_at: string;
  updated_at: string;
}

export type GiftInput = Pick<Gift, 'title' | 'description' | 'url' | 'image_path' | 'price' | 'category' | 'details' | 'preferences' | 'notes' | 'priority'>;

/** Visible uniquement pour les cadeaux des AUTRES (la base ne renvoie jamais celles de mes cadeaux). */
export interface Reservation {
  gift_id: string;
  room_id: string;
  gift_owner_id: string;
  reserver_id: string;
  status: 'reserved' | 'purchased';
  updated_at: string;
}
