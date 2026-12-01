import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router';
import { Icon, type IconName } from './components/Icon';
import { UpdateBanner } from './components/UpdateBanner';
import { Calculator } from './features/calculator/Calculator';
import { ChemicalForm } from './features/catalog/ChemicalForm';
import { FilmForm } from './features/catalog/FilmForm';
import { RecipeForm } from './features/catalog/RecipeForm';
import { Chemistry } from './features/chemistry/Chemistry';
import { BathMonitor } from './features/development/BathMonitor';
import { Development } from './features/development/Development';
import { ResumeBanner } from './features/development/ResumeBanner';
import { Feedback } from './features/feedback/Feedback';
import { useActiveSession } from './features/development/useActiveSession';
import { FilmDetail } from './features/history/FilmDetail';
import { Films } from './features/films/Films';
import { FilmSetup } from './features/films/FilmSetup';
import { History } from './features/history/History';
import { ManualEntry } from './features/history/ManualEntry';
import { Home } from './features/home/Home';
import { Labels } from './features/labels/Labels';
import { Preparation } from './features/preparation/Preparation';
import { Settings } from './features/settings/Settings';
import { Simulator } from './features/simulator/Simulator';
import { withDefaults } from './domain/settings';
import { applyAppearance } from './infrastructure/appearance';
import { db } from './infrastructure/db';

const NAV: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Accueil', icon: 'home' },
  { to: '/films', label: 'Films', icon: 'film' },
  { to: '/chimie', label: 'Chimie', icon: 'flask' },
  { to: '/historique', label: 'Historique', icon: 'archive' },
  { to: '/parametres', label: 'Paramètres', icon: 'sliders' },
];

export function App() {
  const stored = useLiveQuery(() => db.settings.get('app'));
  const { pathname } = useLocation();
  const active = useActiveSession();

  const { theme, palette, fontScale, fontFamily } = withDefaults(stored);
  const loaded = stored !== undefined;
  useEffect(() => {
    if (loaded) applyAppearance({ theme, palette, fontScale, fontFamily });
  }, [loaded, theme, palette, fontScale, fontFamily]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <>
      {/* Reste monté d'un écran à l'autre : les alertes ne sont ni interrompues ni rejouées. */}
      <BathMonitor active={active} />
      {/* Mode développement : plein écran, avec sortie explicite et reprise persistante. */}
      {pathname === '/developpement' ? <Development active={active} /> : <Shell active={active} />}
      <Feedback inCycle={pathname === '/developpement'} />
    </>
  );
}

function Shell({ active }: { active: ReturnType<typeof useActiveSession> }) {
  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand">
          <img src="/logo.svg" alt="" width="32" height="32" />
          <span>ARGENTIKLAB</span>
        </Link>
      </header>
      <nav className="nav" aria-label="Navigation principale">
        {NAV.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.to === '/'}>
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
      <main className="content">
        {active && <ResumeBanner active={active} />}
        <UpdateBanner blocked={active !== null} />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/films" element={<Films />} />
          <Route path="/films/nouvelle" element={<FilmForm />} />
          <Route path="/films/:filmId" element={<FilmSetup />} />
          <Route path="/films/:filmId/modifier" element={<FilmForm />} />
          <Route path="/films/:filmId/recettes/nouvelle" element={<RecipeForm />} />
          <Route path="/recettes/:recipeId" element={<Simulator />} />
          <Route path="/recettes/:recipeId/modifier" element={<RecipeForm />} />
          <Route path="/preparation/:recipeId" element={<Preparation />} />
          <Route path="/chimie" element={<Chemistry />} />
          <Route path="/chimie/nouveau" element={<ChemicalForm />} />
          <Route path="/chimie/:chemicalId/modifier" element={<ChemicalForm />} />
          <Route path="/calculateur" element={<Calculator />} />
          <Route path="/historique" element={<History />} />
          <Route path="/historique/saisie" element={<ManualEntry />} />
          <Route path="/historique/:filmRunId" element={<FilmDetail />} />
          <Route path="/historique/:filmRunId/modifier" element={<ManualEntry />} />
          <Route path="/etiquettes" element={<Labels />} />
          <Route path="/parametres" element={<Settings />} />
          <Route path="*" element={<p>Page introuvable. <Link to="/">Retour à l'accueil</Link></p>} />
        </Routes>
      </main>
    </div>
  );
}
