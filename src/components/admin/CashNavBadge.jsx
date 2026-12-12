import { useCashTransfers } from '../../context/CashTransferContext'
import styles from './AdminLayout.module.css'

export default function CashNavBadge() {
  const { count } = useCashTransfers()
  if (!count) return null
  return <span className={styles.navBadge}>{count}</span>
}
