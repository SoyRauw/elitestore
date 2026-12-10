import { Suspense, lazy } from 'react'
import { Routes, Route, Outlet, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './hooks/useAuth'
import { StoreProvider } from './context/StoreContext'
import { StorefrontProvider } from './context/StorefrontContext'
import { DayDiscountsProvider } from './context/DayDiscountsContext'

/* Store Components */
import Navbar from './components/store/Navbar'
import Home from './pages/store/Home'
import StorePortal from './pages/store/StorePortal'
import MenStoreGate from './pages/store/MenStoreGate'
import Footer from './components/store/Footer'

import ScrollToTop from './components/store/ScrollToTop'

const Catalog = lazy(() => import('./pages/store/Catalog'))
const ProductDetailPage = lazy(() => import('./pages/store/ProductDetailPage'))
const Nosotros = lazy(() => import('./pages/store/Nosotros'))
const UsaHome = lazy(() => import('./pages/store/UsaHome'))
const MenHome = lazy(() => import('./pages/store/MenHome'))
const MenPreview = lazy(() => import('./pages/store/MenPreview'))

/* Admin Components — lazy loaded to keep public bundle small */
import AdminLogin from './pages/admin/AdminLogin'

const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'))
const AdminProducts = lazy(() => import('./pages/admin/AdminProducts'))
const AdminInventory = lazy(() => import('./pages/admin/AdminInventory'))
const AdminCategories = lazy(() => import('./pages/admin/AdminCategories'))
const AdminMovements = lazy(() => import('./pages/admin/AdminMovements'))
const AdminMovementDetail = lazy(() => import('./pages/admin/AdminMovementDetail'))
const AdminPOS = lazy(() => import('./pages/admin/AdminPOS'))
const AdminCash = lazy(() => import('./pages/admin/AdminCash'))
const AdminCustomers = lazy(() => import('./pages/admin/AdminCustomers'))
const AdminCoupons = lazy(() => import('./pages/admin/AdminCoupons'))
const AdminReports = lazy(() => import('./pages/admin/AdminReports'))
const AdminReturns = lazy(() => import('./pages/admin/AdminReturns'))
const AdminApartados = lazy(() => import('./pages/admin/AdminApartados'))
const AdminGiftCards = lazy(() => import('./pages/admin/AdminGiftCards'))
const AdminGifts = lazy(() => import('./pages/admin/AdminGifts'))
const AdminFinance = lazy(() => import('./pages/admin/AdminFinance'))
const AdminSupply = lazy(() => import('./pages/admin/AdminSupply'))
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers'))

const ADMIN_ONLY_ROUTES = [
  '/admin/dashboard',
  '/admin/categories',
  '/admin/products',
  '/admin/reports',
  '/admin/finance',
  '/admin/abastecimiento',
  '/admin/users',
  '/admin/gifts',
]

function ProtectedRoute({ children }) {
  const { user, loading, role, isSuperAdmin, storeScope } = useAuth()
  const location = useLocation()

  if (loading) return <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Cargando...</div>

  if (!user) {
    return <Navigate to="/admin" replace />
  }

  const sellerHome = storeScope === 'all' ? '/admin/pos' : '/admin/inventory'

  // Solo el superadmin puede administrar usuarios.
  if (location.pathname.startsWith('/admin/users') && !isSuperAdmin) {
    return <Navigate to={role === 'admin' ? '/admin/dashboard' : sellerHome} replace />
  }

  // POS y Caja solo para usuarios con acceso a todas las tiendas.
  if (
    (location.pathname.startsWith('/admin/pos') || location.pathname.startsWith('/admin/cash')) &&
    storeScope !== 'all'
  ) {
    return <Navigate to={role === 'admin' ? '/admin/dashboard' : sellerHome} replace />
  }

  // Non-admin users cannot access admin-only routes.
  if (role !== 'admin' && ADMIN_ONLY_ROUTES.some(path => location.pathname.startsWith(path))) {
    return <Navigate to={sellerHome} replace />
  }

  return children ? children : <Outlet />
}

function StorefrontLayout({ store }) {
  return (
    <StorefrontProvider store={store}>
      <div className={store === 'usa' ? 'usa-theme' : undefined}>
        <Navbar />
        <Outlet />
        <Footer />
      </div>
    </StorefrontProvider>
  )
}

function PublicLayout() {
  return (
    <DayDiscountsProvider>
      <Outlet />
    </DayDiscountsProvider>
  )
}

function AdminFallback() {
  return (
    <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-cream)' }}>
      Cargando panel...
    </div>
  )
}

function StoreLoading() {
  return (
    <div style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', color: 'var(--color-dark-soft)' }}>
      Cargando...
    </div>
  )
}

function App() {
  return (
    <AuthProvider>
      <ScrollToTop />
      <Routes>
        <Route element={<PublicLayout />}>
          {/* Portal de las tres tiendas */}
          <Route
            path="/"
            element={
              <Suspense fallback={<StoreLoading />}>
                <StorePortal />
              </Suspense>
            }
          />
          <Route path="/men" element={<MenStoreGate />}>
            <Route
              index
              element={
                <Suspense fallback={<StoreLoading />}>
                  <MenHome />
                </Suspense>
              }
            />
            <Route
              path="catalog"
              element={
                <Suspense fallback={<StoreLoading />}>
                  <Catalog />
                </Suspense>
              }
            />
            <Route
              path="product/:id"
              element={
                <Suspense fallback={<StoreLoading />}>
                  <ProductDetailPage />
                </Suspense>
              }
            />
          </Route>
          <Route
            path="/men/preview"
            element={
              <Suspense fallback={<StoreLoading />}>
                <MenPreview />
              </Suspense>
            }
          />

          {/* Store Routes — Women */}
          <Route element={<Suspense fallback={<StoreLoading />}><StorefrontLayout store="elite" /></Suspense>}>
            <Route path="/women" element={<Home />} />
            <Route path="/catalog" element={<Catalog />} />
            <Route path="/product/:id" element={<ProductDetailPage />} />
            <Route path="/nosotros" element={<Nosotros />} />
          </Route>

          {/* Store Routes — USA Super Store */}
          <Route element={<Suspense fallback={<StoreLoading />}><StorefrontLayout store="usa" /></Suspense>}>
            <Route path="/usa" element={<UsaHome />} />
            <Route path="/usa/catalog" element={<Catalog />} />
            <Route path="/usa/product/:id" element={<ProductDetailPage />} />
          </Route>
        </Route>

        {/* Admin Routes */}
        <Route path="/admin" element={<AdminLogin />} />
        <Route element={
          <Suspense fallback={<AdminFallback />}>
            <StoreProvider>
              <ProtectedRoute />
            </StoreProvider>
          </Suspense>
        }>
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/admin/categories" element={<AdminCategories />} />
          <Route path="/admin/products" element={<AdminProducts />} />
          <Route path="/admin/inventory" element={<AdminInventory />} />
          <Route path="/admin/movements" element={<AdminMovements />} />
          <Route path="/admin/movements/:id" element={<AdminMovementDetail />} />
          <Route path="/admin/returns" element={<AdminReturns />} />
          <Route path="/admin/apartados" element={<AdminApartados />} />
          <Route path="/admin/giftcards" element={<AdminGiftCards />} />
          <Route path="/admin/gifts" element={<AdminGifts />} />
          <Route path="/admin/finance" element={<AdminFinance />} />
          <Route path="/admin/abastecimiento" element={<AdminSupply />} />
          <Route path="/admin/pos" element={<AdminPOS />} />
          <Route path="/admin/cash" element={<AdminCash />} />
          <Route path="/admin/reports" element={<AdminReports />} />
          <Route path="/admin/customers" element={<AdminCustomers />} />
          <Route path="/admin/coupons" element={<AdminCoupons />} />
          <Route path="/admin/users" element={<AdminUsers />} />
        </Route>
      </Routes>
    </AuthProvider>
  )
}

export default App
