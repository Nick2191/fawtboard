/**
 * The fawtboard mark: layered neo-pop sonic puff-cloud with a slanted lightning F.
 * Mirrors build/icon.svg.
 */
export default function Logo({ size = 34 }: { size?: number }): React.JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden>
      <rect width="64" height="64" rx="16" fill="#131026" />
      <path
        d="M20.5 49C15.25 49 11 44.75 11 39.5C11 34.95 14.2 31.15 18.45 30.22C19.52 21.65 26.82 15 35.65 15C43.75 15 50.56 20.55 52.47 28.05C56.55 29.15 59.5 32.88 59.5 37.3C59.5 43.76 54.26 49 47.8 49H20.5Z"
        fill="#FF4769"
      />
      <path
        d="M16.5 45C11.25 45 7 40.75 7 35.5C7 30.95 10.2 27.15 14.45 26.22C15.52 17.65 22.82 11 31.65 11C39.75 11 46.56 16.55 48.47 24.05C52.55 25.15 55.5 28.88 55.5 33.3C55.5 39.76 50.26 45 43.8 45H16.5Z"
        fill="#CCFF00"
        stroke="#090714"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path d="M25 19H43L40.5 25H30.5L29.3 28.5H38L36 34H27.8L25.5 40H19.5L25 19Z" fill="#131026" />
      <path d="M49 11L54 7M56 17H61" stroke="#38F2FF" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  )
}
