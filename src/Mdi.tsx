export function Mdi({ path, size = 20 }: { path: string; size?: number }) {
  return (
    <svg
      className="mdi"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  )
}
