import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './app/AppShell';
import { navItems } from './app/navigation';
import { Dashboard } from './pages/Dashboard';
import { SectionPlaceholder } from './pages/SectionPlaceholder';
import { StoresPage } from './pages/stores/StoresPage';
import { OfferingsPage } from './pages/offerings/OfferingsPage';
import { OfferingDetailPage } from './pages/offerings/OfferingDetailPage';

// Sections with a built list screen. Everything else falls back to a placeholder.
const builtScreens: Record<string, JSX.Element> = {
    '/stores': <StoresPage />,
    '/offerings': <OfferingsPage />,
};

// Sections other than the dashboard. They're listed in navItems, so we derive
// the routes from there.
const sectionRoutes = navItems.filter((s) => s.path !== '/');

export function App() {
    return (
        <Routes>
            <Route element={<AppShell />}>
                <Route index element={<Dashboard />} />
                {sectionRoutes.map((s) => (
                    <Route
                        key={s.key}
                        path={s.path}
                        element={builtScreens[s.path] ?? <SectionPlaceholder title={s.label} description={s.cardDescription} />}
                    />
                ))}
                {/* Detail screens (not in the sidebar). */}
                <Route path="/offerings/:offeringId" element={<OfferingDetailPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
        </Routes>
    );
}
