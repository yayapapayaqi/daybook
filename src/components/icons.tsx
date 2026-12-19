import type { Emotion } from '../../shared/types.ts'

const Svg = ({ children, size = 20 }: { children: React.ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
)
const paths = {
  left: <path d="m15 5-7 7 7 7" />,
  right: <path d="m9 5 7 7-7 7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  write: <><path d="M4 20h16" /><path d="m6 16 1-4 9-9 3 3-9 9z" /></>,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M8 3v4M16 3v4" /></>,
  goals: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4" /><path d="M12 12h.01" /></>,
  review: <path d="M5 20V11M12 20V4M19 20v-6" />,
  settings: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  note: <><path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /></>,
  mosaic: <><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></>,
  tonight: <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" />,
  expand: <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />,
  share: <><path d="M12 15V4M8 8l4-4 4 4" /><path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7" /></>,
}
export type IconName = keyof typeof paths
export const Icon = ({ name, size }: { name: IconName; size?: number }) => <Svg size={size}>{paths[name]}</Svg>

const faces: Record<Emotion, React.ReactNode> = {
  joy: <><path d="M8 9.5v.5M16 9.5v.5" /><path d="M7 14c1.2 2.4 3 3.5 5 3.5s3.800-1.100 5-3.500" /></>,
  sadness: <><path d="M8 9.500v.5M16 9.500v.5" /><path d="M8 17c1-1.600 2.400-2.300 4-2.300s3 .7 4 2.300" /><path d="M17.500 12.500v1.500" /></>,
  anger: <><path d="m6.500 7.500 3 1.800M17.500 7.500l-3 1.800" /><path d="M8.500 11.500h.01M15.500 11.500h.01" /><path d="M8.500 16.500h7" /></>,
  fear: <><circle cx="8.300" cy="9.500" r="1.600" /><circle cx="15.700" cy="9.500" r="1.600" /><ellipse cx="12" cy="16.200" rx="1.800" ry="2.200" /></>,
  disgust: <><path d="M6.800 9.800h3M14.200 9.800h3" /><path d="M7.500 16c1-1.300 2-1.300 3 0s2 1.300 3 0 2-1.300 3 0" /></>,
}
export const Face = ({ emotion, size = 24 }: { emotion: Emotion; size?: number }) => (
  <Svg size={size}><circle cx="12" cy="12" r="10" />{faces[emotion]}</Svg>
)
