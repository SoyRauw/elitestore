import { useState } from 'react'
import { Boxes, Receipt, Truck, Wallet } from 'lucide-react'
import AdminLayout from '../../components/admin/AdminLayout'
import InvoicesTab from './supply/InvoicesTab'
import BoxesTab from './supply/BoxesTab'
import ZelleTab from './supply/ZelleTab'
import styles from './AdminSupply.module.css'

const TABS = [
  { id: 'facturas', label: 'Facturas', icon: Receipt, Component: InvoicesTab },
  { id: 'cajas', label: 'Cajas', icon: Boxes, Component: BoxesTab },
  { id: 'zelle', label: 'Cuenta Zelle', icon: Wallet, Component: ZelleTab },
]

export default function AdminSupply() {
  const [tab, setTab] = useState('facturas')
  const Active = TABS.find((item) => item.id === tab)?.Component || InvoicesTab

  return (
    <AdminLayout>
      <div className={styles.page}>
        <div className={styles.topBar}>
          <div>
            <div className={styles.titleRow}>
              <h1 className={styles.pageTitle}><Truck size={22} /> Abastecimiento USA</h1>
              <span className={styles.usaBadge}>USA Super Store</span>
            </div>
            <p className={styles.pageSubtitle}>
              Compras, cajas en camino y cuenta Zelle de la empresa.
            </p>
          </div>
        </div>

        <div className={styles.tabs}>
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`${styles.tab} ${tab === id ? styles.tabActive : ''}`}
              onClick={() => setTab(id)}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>

        <Active />
      </div>
    </AdminLayout>
  )
}
