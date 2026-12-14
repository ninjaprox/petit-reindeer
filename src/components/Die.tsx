import { cn } from '@/lib/utils'

const PIPS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [
    [0, 0],
    [2, 2],
  ],
  3: [
    [0, 0],
    [1, 1],
    [2, 2],
  ],
  4: [
    [0, 0],
    [2, 0],
    [0, 2],
    [2, 2],
  ],
  5: [
    [0, 0],
    [2, 0],
    [1, 1],
    [0, 2],
    [2, 2],
  ],
  6: [
    [0, 0],
    [2, 0],
    [0, 1],
    [2, 1],
    [0, 2],
    [2, 2],
  ],
}

export function Die({ value }: { value: number | null }) {
  const pips = value ? PIPS[value] : []
  return (
    <div
      className="grid aspect-square size-14 shrink-0 grid-cols-3 grid-rows-3 gap-1 rounded-2xl bg-[#FFF9EC] p-2.5 shadow-[0_2px_0_rgba(0,0,0,0.15),inset_0_-3px_0_rgba(0,0,0,0.08)]"
      aria-label={value ? `Die showing ${value}` : 'Die not rolled'}
      role="img"
    >
      {value ? (
        Array.from({ length: 9 }, (_, index) => {
          const x = index % 3
          const y = Math.floor(index / 3)
          const filled = pips.some(([px, py]) => px === x && py === y)
          return (
            <span
              key={index}
              className={cn('rounded-full', filled ? 'bg-[#1B2A25]' : 'bg-transparent')}
            />
          )
        })
      ) : (
        <span className="col-span-3 row-span-3 grid place-items-center font-display text-2xl text-[#1B2A25]/25">
          ?
        </span>
      )}
    </div>
  )
}
