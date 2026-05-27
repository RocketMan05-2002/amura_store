// Single source of truth for navigation. The sidebar renders `navItems` in
// order; the dashboard renders `dashboardCards` in grid order. Both reference
// the same section definitions so labels/paths never drift.
import {
    Briefcase,
    Download,
    Globe,
    Home,
    Megaphone,
    Store,
    Table,
    Tag,
    Video,
    Warehouse,
    Wrench,
    type LucideIcon,
} from 'lucide-react';

export interface NavSection {
    key: string;
    label: string;
    path: string;
    icon: LucideIcon;
    /** Dashboard card subtitle. Empty string → card shows no description. */
    cardDescription: string;
}

const sections = {
    dashboard: { key: 'dashboard', label: 'Dashboard', path: '/', icon: Home, cardDescription: '' },
    stores: { key: 'stores', label: 'Stores', path: '/stores', icon: Store, cardDescription: 'Stores carrying offerings.' },
    offerings: {
        key: 'offerings',
        label: 'Offerings',
        path: '/offerings',
        icon: Briefcase,
        cardDescription: 'Top-level sellable bundles.',
    },
    physicalServices: {
        key: 'physicalServices',
        label: 'Physical Services',
        path: '/physical-services',
        icon: Wrench,
        cardDescription: '',
    },
    digitalServices: {
        key: 'digitalServices',
        label: 'Digital Services',
        path: '/digital-services',
        icon: Video,
        cardDescription: 'Time-bound digital services.',
    },
    physicalProducts: {
        key: 'physicalProducts',
        label: 'Physical Products',
        path: '/physical-products',
        icon: Table,
        cardDescription: 'Tangible goods with stock.',
    },
    digitalProducts: {
        key: 'digitalProducts',
        label: 'Digital Products',
        path: '/digital-products',
        icon: Download,
        cardDescription: 'Downloadable goods.',
    },
    regions: {
        key: 'regions',
        label: 'Regions',
        path: '/regions',
        icon: Globe,
        cardDescription: 'Geographic regions and country bindings.',
    },
    warehouses: {
        key: 'warehouses',
        label: 'Warehouses',
        path: '/warehouses',
        icon: Warehouse,
        cardDescription: 'Warehouses and region bindings.',
    },
    campaigns: {
        key: 'campaigns',
        label: 'Campaigns',
        path: '/campaigns',
        icon: Megaphone,
        cardDescription: 'Promotional campaigns with validity windows.',
    },
    coupons: {
        key: 'coupons',
        label: 'Coupons',
        path: '/coupons',
        icon: Tag,
        cardDescription: 'Discount codes with percent off.',
    },
} satisfies Record<string, NavSection>;

// Sidebar order (matches the reference mockup).
export const navItems: NavSection[] = [
    sections.dashboard,
    sections.stores,
    sections.offerings,
    sections.physicalServices,
    sections.digitalServices,
    sections.physicalProducts,
    sections.digitalProducts,
    sections.regions,
    sections.warehouses,
    sections.campaigns,
    sections.coupons,
];

// Dashboard card grid order (matches the reference mockup).
export const dashboardCards: NavSection[] = [
    sections.campaigns,
    sections.coupons,
    sections.regions,
    sections.stores,
    sections.warehouses,
    sections.offerings,
    sections.digitalProducts,
    sections.digitalServices,
    sections.physicalProducts,
    sections.physicalServices,
];
