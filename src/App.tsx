import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { PublicLayout } from './components/editorial';
import { PortfolioProvider } from './content/portfolio';
import Home from './pages/Home';
import { CollectionPage, CollectionsPage, DesignPage, DesignsPage, GalleryPage, LookbookPage } from './pages/Catalog';
import { ContactPage, NotFound, StoryPage } from './pages/Studio';

const Admin = lazy(() => import('./pages/Admin'));

function ScrollOnNavigation() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, hash]);
  return null;
}

export default function App() {
  return <BrowserRouter><PortfolioProvider>
    <ScrollOnNavigation />
    <Routes>
      <Route path="/admin/*" element={<Suspense fallback={<p className="loading-note" role="status">Opening the studio&hellip;</p>}><Admin /></Suspense>} />
      <Route element={<PublicLayout />}>
        <Route index element={<Home />} />
        <Route path="collections" element={<CollectionsPage />} />
        <Route path="collections/:id" element={<CollectionPage />} />
        <Route path="designs" element={<DesignsPage />} />
        <Route path="designs/:id" element={<DesignPage />} />
        <Route path="lookbook" element={<LookbookPage />} />
        <Route path="gallery" element={<GalleryPage />} />
        <Route path="our-story" element={<StoryPage />} />
        <Route path="about" element={<StoryPage />} />
        <Route path="contact" element={<ContactPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  </PortfolioProvider></BrowserRouter>;
}