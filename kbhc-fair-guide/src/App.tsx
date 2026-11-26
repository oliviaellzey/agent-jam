import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { Spinner } from './components/bits.tsx';
import { Layout } from './components/Layout.tsx';
import { CompanyPage } from './pages/CompanyPage.tsx';
import { Directory } from './pages/Directory.tsx';
import { Guide } from './pages/Guide.tsx';
import { Login } from './pages/Login.tsx';
import { MapPage } from './pages/MapPage.tsx';
import { MyList } from './pages/MyList.tsx';
import { AuthProvider, useAuth } from './state/auth.tsx';
import { DataProvider } from './state/data.tsx';
import { FavoritesProvider } from './state/favorites.tsx';
import { ToastProvider } from './state/toast.tsx';

function Gate() {
  const { status, error, session } = useAuth();
  if (status === 'loading') return <Spinner label="Opening the guide" />;
  if (status === 'error')
    return (
      <div className="mx-auto max-w-md px-5 py-24 text-center">
        <p className="text-lg font-bold">The guide isn’t available right now.</p>
        <p className="mt-2 text-sm text-muted">{error}</p>
      </div>
    );
  // Signed-out visitors only ever see the login page. No company data is requested.
  if (status === 'signedOut' || !session) return <Login />;
  return (
    <DataProvider key={session.userId}>
      <FavoritesProvider key={session.userId}>
        <Layout>
          <Routes>
            <Route path="/" element={<Directory />} />
            <Route path="/company/:id" element={<CompanyPage />} />
            <Route path="/map" element={<MapPage />} />
            <Route path="/my-list" element={<MyList />} />
            <Route path="/guide" element={<Guide />} />
            <Route
              path="*"
              element={
                <div className="py-20 text-center">
                  <p className="text-lg font-bold">This page wandered off.</p>
                  <Link to="/" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-brand px-5 font-semibold text-on-brand">Back to companies</Link>
                </div>
              }
            />
          </Routes>
        </Layout>
      </FavoritesProvider>
    </DataProvider>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Gate />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
