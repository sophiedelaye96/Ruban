export const CATEGORIES = [
  { id: 'livres', label: 'Livres', emoji: '📚' },
  { id: 'mode', label: 'Mode', emoji: '🧣' },
  { id: 'beaute', label: 'Beauté', emoji: '💄' },
  { id: 'high-tech', label: 'High-tech', emoji: '🎧' },
  { id: 'maison', label: 'Maison', emoji: '🕯️' },
  { id: 'cuisine', label: 'Cuisine', emoji: '🍳' },
  { id: 'jeux', label: 'Jeux', emoji: '🎲' },
  { id: 'sport', label: 'Sport', emoji: '🚲' },
  { id: 'experiences', label: 'Expériences', emoji: '🎟️' },
  { id: 'enfants', label: 'Enfants', emoji: '🧸' },
  { id: 'musique', label: 'Musique', emoji: '🎵' },
  { id: 'autre', label: 'Autre', emoji: '✨' },
] as const;

export const categoryOf = (id: string | null | undefined) => CATEGORIES.find((c) => c.id === id);

export const PRIORITIES = {
  1: { label: 'Envie', hearts: 1 },
  2: { label: 'Grande envie', hearts: 2 },
  3: { label: 'Rêve absolu', hearts: 3 },
} as const;

export const ROOM_EMOJIS = ['🎁', '🎄', '🎂', '💝', '🎅', '🥂', '👶', '💍', '🎓', '🏡', '🌟', '🧑‍🤝‍🧑'];
