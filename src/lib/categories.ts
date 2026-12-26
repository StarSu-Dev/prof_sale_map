import type { LucideIcon } from 'lucide-react';
import {
  Baby,
  Building2,
  Car,
  Dumbbell,
  FerrisWheel,
  Flower2,
  Gem,
  GraduationCap,
  Hammer,
  HeartPulse,
  Lamp,
  Palette,
  Pencil,
  Plane,
  ShieldCheck,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Sofa,
  Sparkles,
  Sprout,
  TreePalm,
  UtensilsCrossed,
  Wrench,
  Store,
} from 'lucide-react';

export interface CategoryMeta {
  color: string;
  icon: LucideIcon;
}

export const FALLBACK_META: CategoryMeta = { color: '#475569', icon: Store };

const META: Record<string, CategoryMeta> = {
  'Канцелярия': { color: '#6366f1', icon: Pencil },
  'Спорт': { color: '#e11d48', icon: Dumbbell },
  'Туризм': { color: '#0284c7', icon: Plane },
  'Хобби': { color: '#9333ea', icon: Palette },
  'Красота': { color: '#db2777', icon: Sparkles },
  'Для детей': { color: '#f59e0b', icon: Baby },
  'Обучение': { color: '#2563eb', icon: GraduationCap },
  'Услуги': { color: '#0d9488', icon: Wrench },
  'Строительство и ремонт': { color: '#ea580c', icon: Hammer },
  'Ювелирные салоны': { color: '#b45309', icon: Gem },
  'Мебель': { color: '#92400e', icon: Sofa },
  'Сотовая связь': { color: '#4f46e5', icon: Smartphone },
  'Цветы': { color: '#e11d48', icon: Flower2 },
  'Развлечения': { color: '#c026d3', icon: FerrisWheel },
  'Отдых': { color: '#0891b2', icon: TreePalm },
  'Здоровье': { color: '#16a34a', icon: HeartPulse },
  'Столовые кафе рестораны': { color: '#ea580c', icon: UtensilsCrossed },
  'Авто': { color: '#475569', icon: Car },
  'Недвижимость': { color: '#0369a1', icon: Building2 },
  'Страхование и охрана': { color: '#334155', icon: ShieldCheck },
  'Продукты': { color: '#65a30d', icon: ShoppingBasket },
  'Дом и уют': { color: '#b45309', icon: Lamp },
  'Одежда и обувь': { color: '#7c3aed', icon: Shirt },
  'Сад огород': { color: '#15803d', icon: Sprout },
};

export function getCategoryMeta(categoryId: string): CategoryMeta {
  return META[categoryId] ?? FALLBACK_META;
}

export const PRECISION_LABEL: Record<string, string> = {
  building: 'точный адрес',
  quarter: 'по кварталу',
  street: 'по улице',
  landmark: 'по ориентиру',
  city: 'центр города',
  none: 'нет на карте',
};
