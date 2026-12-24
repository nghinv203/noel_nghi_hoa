import type { BeatId } from '../state/director'
import type { Layer } from '../audio/violinScore'

export const audioConfig = {
  /** Có file này thì phát lặp nó thay cho bản violin tự sáng tác (đặt file có bản quyền hợp lệ). */
  overrideTrack: '/audio/violin.mp3',
  masterVolume: 0.8,
  fadeInSeconds: 3,
  /** Âm lượng nhạc và các lớp được bật theo từng beat. */
  mood: {
    gift: { volume: 0.55, layers: ['pad'] },
    garden: { volume: 0.7, layers: ['bass', 'pad', 'melody'] },
    hearts: { volume: 0.72, layers: ['bass', 'pad', 'melody'] },
    confession: { volume: 0.62, layers: ['bass', 'pad', 'melody'] },
    letter: { volume: 0.45, layers: ['bass', 'pad'] },
    crystal: { volume: 0.6, layers: ['bass', 'pad', 'melody'] },
    finale: { volume: 0.85, layers: ['bass', 'pad', 'melody'] },
  } satisfies Record<BeatId, { volume: number; layers: Layer[] }>,
}
