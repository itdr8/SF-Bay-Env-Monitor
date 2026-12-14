// A small engraved panorama drawn for the masthead.
export default function Bridge() {
  return (
    <svg className="bridge" aria-hidden="true" viewBox="0 0 218 112" fill="none">
      <circle cx="151" cy="47" r="27" fill="#edb36c" opacity=".88" />
      <path d="M34 84Q51 76 63 77T111 65T150 61T188 50T225 51V97H50" fill="#9bb8a9" />
      <path d="M25 85Q42 82 62 79L93 74 109 77 139 68 189 67 219 55V97H25" fill="#67968a" />
      <path d="M6 87H219V112H3" fill="#a5c9c4" />
      <g stroke="var(--paper)" strokeWidth="1.15" opacity=".8">
        <path d="M3 91H75m10 0h25m14 0h35M55 95h54m30 0h44M17 100h48m6 0h26m15 0h51M58 105h62m14 0h35M14 109h20m6 0h34" />
        <path d="M119 35h25m-17 4h28m-2 11h28m-21 3h29" opacity=".6" />
      </g>
      <g stroke="#a54932" strokeLinejoin="round" strokeLinecap="round">
        <path d="M14 84L225 64" strokeWidth="2.3" />
        <path d="M15 85L223 67" strokeWidth=".8" />
        <path d="M18 83Q54 77 75 46Q117 111 172 13Q192 49 221 62" strokeWidth="1.4" />
        <path d="M79 46Q122 111 180 13Q197 44 221 58" />
        {[...Array(14)].map((_, i) => {
          const t = (i + 1) / 15
          const x = 75 + 84 * t + 13 * t * t
          const y = 46 + 130 * t - 163 * t * t
          return <path key={i} d={`M${x} ${y}V${83 - (x - 14) * 0.093}`} strokeWidth=".65" />
        })}
        <path d="M44 75v5m9-10v9m9-16v15m6-21v21m121-41v29m10-18v17m10-10v9" strokeWidth=".7" />
        <g strokeWidth="2.9">
          <path d="M172 12l-1 78m9-78 1 78M172 17h8m-8 11h8m-8 11h8m-8 11h8m-8 11h8" />
        </g>
        <path d="M75 45v42m4-42v42m-4-39h4m-4 7h4m-4 7h4m-4 7h4m-4 6h4" strokeWidth="1.6" />
        <path d="M72 88h10m86 2h16" strokeWidth="3" />
      </g>
      <path d="M119 112Q136 105 147 105Q163 92 182 90L208 74 221 74V112" fill="#285e56" />
      <path d="M5 99L40 92 53 93 65 99 116 111H0" fill="#659283" />
      <g stroke="#365f56" strokeWidth="1.25" strokeLinecap="round">
        <path d="M77 27q5-1 7 2q1-4 7-5M105 17q3 0 5 2q1-2 5-3M101 36q3-1 5 2q2-3 5-3" />
      </g>
    </svg>
  )
}
