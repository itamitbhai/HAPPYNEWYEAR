import { motion } from 'framer-motion'
import { toggleMusic, useMusicOn } from '../lib/audio'
import { useUi } from '../lib/journey'

export default function MusicPlayer() {
  const on = useMusicOn()
  const shown = useUi((s) => s.phase !== 'intro')
  if (!shown) return null
  return (
    <motion.button
      type="button"
      className={`round music ${on ? 'is-on' : ''}`}
      aria-pressed={on}
      aria-label="Music"
      title={on ? 'Turn the music off' : 'Turn the music on'}
      onClick={toggleMusic}
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.9 }}
      transition={{ type: 'spring', stiffness: 260, damping: 18 }}
    >
      <span className="music__bars" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </span>
    </motion.button>
  )
}
