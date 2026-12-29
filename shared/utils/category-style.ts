export const categoryColors = [
  'red', 'orange', 'amber', 'lime', 'emerald', 'teal', 'sky', 'blue', 'violet', 'fuchsia', 'pink', 'slate'
] as const

/** Nomi delle icone Lucide: finiscono tutte nel bundle, vedi nuxt.config.ts. */
export const categoryIcons = [
  'shopping-cart', 'house', 'car', 'fuel', 'utensils', 'coffee', 'heart-pulse', 'shirt',
  'zap', 'smartphone', 'plane', 'train-front', 'gift', 'graduation-cap', 'dumbbell', 'paw-print',
  'baby', 'clapperboard', 'book-open', 'wrench', 'scissors', 'piggy-bank', 'receipt', 'tag'
] as const

export const spaceIcons = ['user', 'house', 'users', 'heart', 'briefcase', 'plane', 'car', 'paw-print'] as const

/** Tutte le icone che un record può avere. */
export const recordIcons = [...new Set<string>([...categoryIcons, ...spaceIcons])]

export const suggestedCategories = [
  { id: '5f0c1c1e-0001-4000-8000-000000000001', key: 'groceries', color: 'emerald', icon: 'shopping-cart' },
  { id: '5f0c1c1e-0002-4000-8000-000000000002', key: 'home', color: 'blue', icon: 'house' },
  { id: '5f0c1c1e-0003-4000-8000-000000000003', key: 'transport', color: 'orange', icon: 'car' },
  { id: '5f0c1c1e-0004-4000-8000-000000000004', key: 'restaurants', color: 'red', icon: 'utensils' },
  { id: '5f0c1c1e-0005-4000-8000-000000000005', key: 'health', color: 'pink', icon: 'heart-pulse' },
  { id: '5f0c1c1e-0006-4000-8000-000000000006', key: 'leisure', color: 'violet', icon: 'clapperboard' },
  { id: '5f0c1c1e-0007-4000-8000-000000000007', key: 'clothing', color: 'amber', icon: 'shirt' },
  { id: '5f0c1c1e-0008-4000-8000-000000000008', key: 'other', color: 'slate', icon: 'tag' }
] as const
