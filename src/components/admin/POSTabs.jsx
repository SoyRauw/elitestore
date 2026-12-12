import { useEffect, useRef } from 'react'
import { Plus, ShoppingBag, X } from 'lucide-react'
import { tabItemCount, tabTitle } from '../../lib/posTabs'
import styles from './POSTabs.module.css'

export default function POSTabs({
  tabs,
  activeTabId,
  maxTabs = 8,
  disabled = false,
  onSelect,
  onNew,
  onClose,
}) {
  const activeRef = useRef(null)

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeTabId])

  const atLimit = tabs.length >= maxTabs

  return (
    <div className={styles.bar} role="tablist" aria-label="Ventas abiertas">
      <div className={styles.scroll}>
        {tabs.map((tab) => {
          const active = tab.id === activeTabId
          const count = tabItemCount(tab)
          const title = tabTitle(tab)
          const idNumber = String(tab.customer?.id_number || '').trim()
          const tooltip = `${title}${idNumber ? ` · ${idNumber}` : ''} · ${count} artículo${count === 1 ? '' : 's'}`

          return (
            <div key={tab.id} className={`${styles.tab} ${active ? styles.tabActive : ''}`}>
              <button
                type="button"
                role="tab"
                aria-selected={active}
                className={styles.tabMain}
                onClick={() => onSelect(tab.id)}
                disabled={disabled}
                title={tooltip}
                ref={active ? activeRef : null}
              >
                <ShoppingBag size={13} className={styles.tabIcon} />
                <span className={styles.tabName}>{title}</span>
                {count > 0 && <span className={styles.tabCount}>{count}</span>}
              </button>
              <button
                type="button"
                className={styles.tabClose}
                onClick={(event) => {
                  event.stopPropagation()
                  onClose(tab)
                }}
                disabled={disabled}
                aria-label={`Cerrar ${title}`}
                title={`Cerrar ${title}`}
              >
                <X size={12} />
              </button>
            </div>
          )
        })}
      </div>
      <button
        type="button"
        className={styles.newTab}
        onClick={onNew}
        disabled={disabled || atLimit}
        title={atLimit ? `Máximo ${maxTabs} ventas abiertas` : 'Nueva venta'}
      >
        <Plus size={14} />
        <span>Nueva venta</span>
      </button>
    </div>
  )
}
