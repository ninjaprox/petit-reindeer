const FLAKES = [
  { left: 6, top: 8, size: 5, delay: 0, duration: 14 },
  { left: 18, top: 32, size: 3, delay: 3, duration: 18 },
  { left: 31, top: 12, size: 4, delay: 1, duration: 16 },
  { left: 44, top: 40, size: 3, delay: 5, duration: 20 },
  { left: 57, top: 6, size: 6, delay: 2, duration: 15 },
  { left: 72, top: 28, size: 4, delay: 4, duration: 19 },
  { left: 86, top: 14, size: 3, delay: 0, duration: 17 },
  { left: 93, top: 46, size: 5, delay: 6, duration: 21 },
  { left: 12, top: 62, size: 4, delay: 2, duration: 18 },
  { left: 38, top: 72, size: 3, delay: 7, duration: 22 },
  { left: 63, top: 58, size: 5, delay: 1, duration: 16 },
  { left: 81, top: 76, size: 3, delay: 4, duration: 20 },
]

/** Quiet drifting snow behind the interface. */
export function Snowfall() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      {FLAKES.map((flake, index) => (
        <span
          key={index}
          className="snowflake absolute rounded-full bg-[#F7F0DF]"
          style={{
            left: `${flake.left}%`,
            top: `${flake.top}%`,
            width: flake.size,
            height: flake.size,
            animationDelay: `${flake.delay}s`,
            animationDuration: `${flake.duration}s`,
          }}
        />
      ))}
    </div>
  )
}
