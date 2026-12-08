import { getCategoryVisual } from '../../lib/categoryVisuals'
import styles from './CategoryArtwork.module.css'

export default function CategoryArtwork({ category, label, size = 'card', className = '', variant = 'usa' }) {
  const visual = getCategoryVisual(category)
  const Icon = visual.icon
  const isMen = variant === 'men'

  return (
    <div
      className={`${styles.art} ${styles[size] || ''} ${isMen ? styles.men : ''} ${className}`}
      style={{
        '--from': isMen ? '#0B0B0F' : visual.from,
        '--to': isMen ? '#1E3A8A' : visual.to,
        '--accent': isMen ? '#C0C0C0' : visual.accent,
      }}
      aria-hidden="true"
    >
      <span className={styles.pattern} />
      <span className={styles.glow} />
      <Icon className={styles.icon} strokeWidth={1.25} />
      <span className={styles.brand}>{isMen ? "ELITE STORE MEN'S" : 'USA SUPER STORE'}</span>
      <span className={styles.category}>{label || visual.label}</span>
    </div>
  )
}
