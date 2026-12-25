import {
  Bell,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleExclamationPoint,
  CircleSlash,
  CircleX,
  Clock,
  Code,
  Copy,
  Download,
  Ellipsis,
  ExternalLink,
  Eye,
  EyeOff,
  Flashlight,
  Globe,
  Hourglass,
  Info,
  Keyboard,
  Link,
  Lock,
  LogOut,
  MapPin,
  Minus,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  Share,
  SlidersHorizontal,
  Star,
  Trash,
  Upload,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { SVGProps } from 'react'

// docs/02 §5.1.3: semantic glyph names, each mapped to one lucide-react icon (pinned in package.json) in this file only.
const ICONS = {
  back: ChevronLeft,
  close: X,
  'chevron-right': ChevronRight,
  'chevron-down': ChevronDown,
  plus: Plus,
  minus: Minus,
  search: Search,
  bell: Bell,
  globe: Globe,
  filter: SlidersHorizontal,
  share: Share,
  more: Ellipsis,
  check: Check,
  'check-circle': CircleCheck,
  'x-circle': CircleX,
  alert: CircleExclamationPoint,
  info: Info,
  clock: Clock,
  hourglass: Hourglass,
  pencil: Pencil,
  send: Send,
  lock: Lock,
  eye: Eye,
  'eye-off': EyeOff,
  external: ExternalLink,
  download: Download,
  copy: Copy,
  link: Link,
  code: Code,
  play: Play,
  upload: Upload,
  trash: Trash,
  star: Star,
  'star-filled': Star,
  'map-pin': MapPin,
  calendar: Calendar,
  users: Users,
  camera: Camera,
  torch: Flashlight,
  keyboard: Keyboard,
  'wifi-off': WifiOff,
  refresh: RefreshCw,
  'sign-out': LogOut,
  'sound-on': Volume2,
  'sound-off': VolumeX,
  'qr-off': CircleSlash,
  settings: Settings,
} satisfies Record<string, LucideIcon>

export type GlyphName = keyof typeof ICONS
export const GLYPH_NAMES = Object.keys(ICONS) as GlyphName[]

type GlyphProps = Omit<SVGProps<SVGSVGElement>, 'ref'> & { name: GlyphName; size?: 16 | 20 | 24 }

/** A 2 px round-cap line icon in currentColor; always decorative (the control carries the name). */
export function Glyph({ name, size = 24, className, ...rest }: GlyphProps) {
  const Icon = ICONS[name]
  return (
    <Icon
      size={size}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill={name === 'star-filled' ? 'currentColor' : 'none'}
      aria-hidden="true"
      focusable="false"
      className={className}
      {...rest}
    />
  )
}
