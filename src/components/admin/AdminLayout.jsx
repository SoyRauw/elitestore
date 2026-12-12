import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ShoppingBag, BarChart2, FolderTree, Package, Tag, LogOut, Menu, X, Store, Banknote, Users, Gift, FileText, Shield, RotateCcw, Bookmark, CreditCard, Wallet, HeartHandshake, Boxes } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { useStore } from '../../context/StoreContext'
import { usePageMeta } from '../../lib/seo'
import { CashTransferProvider } from '../../context/CashTransferContext'
import CashTransferNotifier from './CashTransferNotifier'
import CashNavBadge from './CashNavBadge'
import styles from './AdminLayout.module.css'

export default function AdminLayout({ children }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const { signOut, isAdmin, isSuperAdmin, storeScope } = useAuth()
  const { store, setStore, storeLabel, availableStores, canSwitchStore } = useStore()
  const navigate = useNavigate()
  const location = useLocation()

  usePageMeta({
    title: 'Panel | Elite Store',
    description: 'Panel de administración de Elite Store.',
    path: location.pathname,
    noindex: true,
  })

  const handleSignOut = async () => {
    await signOut()
    navigate('/admin')
  }

  return (
    <CashTransferProvider>
    <div className={styles.page}>
      <div className={styles.mobileHeader}>
        <div className={styles.mobileLogo}>
          <ShoppingBag size={20} /><span>Elite Store</span>
        </div>
        <button className={styles.hamburger} onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {menuOpen && <div className={styles.overlay} onClick={() => setMenuOpen(false)} />}

      <aside className={`${styles.sidebar} ${menuOpen ? styles.sidebarOpen : ''}`}>
        <div className={styles.sidebarLogo}>
          <ShoppingBag size={20} /><span>Elite Store</span>
        </div>
        <div className={styles.storeSwitcher}>
          <label htmlFor="admin-store">Tienda</label>
          {canSwitchStore ? (
            <select
              id="admin-store"
              value={store}
              onChange={(event) => setStore(event.target.value)}
            >
              {availableStores.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
          ) : (
            <div className={styles.storeFixed}>{storeLabel}</div>
          )}
        </div>
        <nav className={styles.sidebarNav}>
          {isAdmin && (
            <Link onClick={() => setMenuOpen(false)} to="/admin/dashboard" className={`${styles.navItem} ${location.pathname==='/admin/dashboard'?styles.navActive:''}`}><BarChart2 size={18} /> Dashboard</Link>
          )}
          {isAdmin && (
            <Link onClick={() => setMenuOpen(false)} to="/admin/categories" className={`${styles.navItem} ${location.pathname==='/admin/categories'?styles.navActive:''}`}><FolderTree size={18} /> Categorías</Link>
          )}
          {isAdmin && (
            <Link onClick={() => setMenuOpen(false)} to="/admin/products" className={`${styles.navItem} ${location.pathname==='/admin/products'?styles.navActive:''}`}><Package size={18} /> Productos</Link>
          )}
          <Link onClick={() => setMenuOpen(false)} to="/admin/inventory" className={`${styles.navItem} ${location.pathname==='/admin/inventory'?styles.navActive:''}`}><Tag size={18} /> Inventario</Link>
          <Link onClick={() => setMenuOpen(false)} to="/admin/movements" className={`${styles.navItem} ${location.pathname==='/admin/movements'?styles.navActive:''}`}><ShoppingBag size={18} /> Movimientos</Link>
          <Link onClick={() => setMenuOpen(false)} to="/admin/returns" className={`${styles.navItem} ${location.pathname==='/admin/returns'?styles.navActive:''}`}><RotateCcw size={18} /> Devoluciones</Link>
          <Link onClick={() => setMenuOpen(false)} to="/admin/apartados" className={`${styles.navItem} ${location.pathname==='/admin/apartados'?styles.navActive:''}`}><Bookmark size={18} /> Apartados</Link>
          <Link onClick={() => setMenuOpen(false)} to="/admin/giftcards" className={`${styles.navItem} ${location.pathname==='/admin/giftcards'?styles.navActive:''}`}><CreditCard size={18} /> Giftcards</Link>
          {isAdmin && (
            <Link onClick={() => setMenuOpen(false)} to="/admin/gifts" className={`${styles.navItem} ${location.pathname==='/admin/gifts'?styles.navActive:''}`}><HeartHandshake size={18} /> Regalos</Link>
          )}
          {isAdmin && (
            <Link onClick={() => setMenuOpen(false)} to="/admin/finance" className={`${styles.navItem} ${location.pathname==='/admin/finance'?styles.navActive:''}`}><Wallet size={18} /> Finanzas</Link>
          )}
          {isAdmin && (
            <Link onClick={() => setMenuOpen(false)} to="/admin/abastecimiento" className={`${styles.navItem} ${location.pathname.startsWith('/admin/abastecimiento')?styles.navActive:''}`}><Boxes size={18} /> Abastecimiento USA</Link>
          )}
          {storeScope === 'all' && (
            <>
              <Link onClick={() => setMenuOpen(false)} to="/admin/pos" className={`${styles.navItem} ${location.pathname==='/admin/pos'?styles.navActive:''}`}><Store size={18} /> POS</Link>
              <Link onClick={() => setMenuOpen(false)} to="/admin/cash" className={`${styles.navItem} ${location.pathname==='/admin/cash'?styles.navActive:''}`}><Banknote size={18} /> Caja <CashNavBadge /></Link>
            </>
          )}
          {isAdmin && (
            <Link onClick={() => setMenuOpen(false)} to="/admin/reports" className={`${styles.navItem} ${location.pathname==='/admin/reports'?styles.navActive:''}`}><FileText size={18} /> Reportes</Link>
          )}
          <Link onClick={() => setMenuOpen(false)} to="/admin/customers" className={`${styles.navItem} ${location.pathname==='/admin/customers'?styles.navActive:''}`}><Users size={18} /> Clientes</Link>
          <Link onClick={() => setMenuOpen(false)} to="/admin/coupons" className={`${styles.navItem} ${location.pathname==='/admin/coupons'?styles.navActive:''}`}><Gift size={18} /> Cupones</Link>
          {isSuperAdmin && (
            <Link onClick={() => setMenuOpen(false)} to="/admin/users" className={`${styles.navItem} ${location.pathname==='/admin/users'?styles.navActive:''}`}><Shield size={18} /> Usuarios</Link>
          )}
        </nav>
        <button className={styles.logoutBtn} onClick={handleSignOut}>
          <LogOut size={16} /> Salir
        </button>
      </aside>

      <main className={styles.main}>
        {children}
      </main>
      <CashTransferNotifier />
    </div>
    </CashTransferProvider>
  )
}
