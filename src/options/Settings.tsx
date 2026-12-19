import { lazy, Suspense, useMemo } from 'react';
import type { BrowserCapabilities } from '../service/browser/capabilities';
import { i18n } from '../service/i18n/i18n';
import { Header, Navbar } from './components';
import { NavigationContext, PageType, usePage } from './hooks/page';

const GeneralPage = lazy(() => import('./pages/general/GeneralPage').then(module => ({ default: module.GeneralPage })));
const MenuPage = lazy(() => import('./pages/menu/MenuPage').then(module => ({ default: module.MenuPage })));
const FilterPage = lazy(() => import('./pages/filter/FilterPage').then(module => ({ default: module.FilterPage })));
const WordPage = lazy(() => import('./pages/word/WordPage').then(module => ({ default: module.WordPage })));
const AboutPage = lazy(() => import('./pages/about/AboutPage').then(module => ({ default: module.AboutPage })));

export function Settings({ capabilities }: { capabilities: BrowserCapabilities }) {
  const [{ page, visited }, setPage] = usePage();
  const pages = useMemo(
    () => ({
      [PageType.general]: <GeneralPage capabilities={capabilities} />,
      [PageType.menu]: capabilities.contextMenus && <MenuPage />,
      [PageType.filter]: <FilterPage />,
      [PageType.word]: <WordPage />,
      [PageType.about]: <AboutPage />,
    }),
    [capabilities],
  );

  return (
    <main className="options-main">
      <Header capabilities={capabilities} setPage={setPage} />
      <Navbar page={page} setPage={setPage} capabilities={capabilities} />
      <div className="settings-content">
        {visited.map(type => (
          <div key={type} hidden={page.type !== type}>
            <NavigationContext value={page.type === type ? { page, setPage } : null}>
              <Suspense fallback={<p role="status">{i18n.getMessage('UI_LOADING')}</p>}>{pages[type]}</Suspense>
            </NavigationContext>
          </div>
        ))}
      </div>
    </main>
  );
}
