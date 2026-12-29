import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';

export type TabIconName =
  | 'home'
  | 'calendar'
  | 'staff'
  | 'clock'
  | 'shield'
  | 'folder'
  | 'qr'
  | 'grid'
  | 'user'
  | 'users'
  | 'building'
  | 'check'
  | 'chart'
  | 'schedule'
  | 'eye'
  | 'eye-off';

interface IconProps {
  name: TabIconName;
  color: string;
  size?: number;
}

export function AppIcon({ name, color, size = 22 }: IconProps) {
  const common = {
    stroke: color,
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };

  switch (name) {
    case 'home':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path d="M3 10.5 12 3l9 7.5" {...common} />
          <Path d="M5 9.5V20h14V9.5" {...common} />
        </Svg>
      );
    case 'calendar':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Rect x="3" y="5" width="18" height="16" rx="2" {...common} />
          <Line x1="16" y1="3" x2="16" y2="7" {...common} />
          <Line x1="8" y1="3" x2="8" y2="7" {...common} />
          <Line x1="3" y1="10" x2="21" y2="10" {...common} />
        </Svg>
      );
    case 'staff':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" {...common} />
          <Circle cx="9" cy="7" r="4" {...common} />
          <Path d="M22 21v-2a4 4 0 0 0-3-3.87" {...common} />
          <Path d="M16 3.13a4 4 0 0 1 0 7.75" {...common} />
        </Svg>
      );
    case 'clock':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Circle cx="12" cy="12" r="9" {...common} />
          <Polyline points="12 7 12 12 15.5 14" {...common} />
        </Svg>
      );
    case 'shield':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" {...common} />
        </Svg>
      );
    case 'folder':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path
            d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"
            {...common}
          />
        </Svg>
      );
    case 'qr':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Rect x="3" y="3" width="7" height="7" rx="1" {...common} />
          <Rect x="14" y="3" width="7" height="7" rx="1" {...common} />
          <Rect x="3" y="14" width="7" height="7" rx="1" {...common} />
          <Path d="M14 14h3v3h-3zM19 19h2v2h-2zM14 20h3" {...common} />
        </Svg>
      );
    case 'grid':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Rect x="3" y="3" width="7" height="7" rx="1.5" {...common} />
          <Rect x="14" y="3" width="7" height="7" rx="1.5" {...common} />
          <Rect x="3" y="14" width="7" height="7" rx="1.5" {...common} />
          <Rect x="14" y="14" width="7" height="7" rx="1.5" {...common} />
        </Svg>
      );
    case 'user':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Circle cx="12" cy="8" r="4" {...common} />
          <Path d="M4 21v-2a6 6 0 0 1 16 0v2" {...common} />
        </Svg>
      );
    case 'users':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Circle cx="12" cy="7" r="4" {...common} />
          <Path d="M5.5 21a6.5 6.5 0 0 1 13 0" {...common} />
        </Svg>
      );
    case 'building':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Rect x="4" y="3" width="16" height="18" rx="2" {...common} />
          <Line x1="9" y1="8" x2="9" y2="8.01" {...common} />
          <Line x1="15" y1="8" x2="15" y2="8.01" {...common} />
          <Line x1="9" y1="12" x2="9" y2="12.01" {...common} />
          <Line x1="15" y1="12" x2="15" y2="12.01" {...common} />
          <Path d="M9 21v-4h6v4" {...common} />
        </Svg>
      );
    case 'check':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Rect x="3" y="4" width="18" height="16" rx="2" {...common} />
          <Polyline points="8 12 11 15 16 9" {...common} />
        </Svg>
      );
    case 'chart':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Line x1="4" y1="20" x2="20" y2="20" {...common} />
          <Rect x="6" y="11" width="3" height="9" {...common} />
          <Rect x="11" y="6" width="3" height="14" {...common} />
          <Rect x="16" y="14" width="3" height="6" {...common} />
        </Svg>
      );
    case 'schedule':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Rect x="3" y="4" width="18" height="16" rx="2" {...common} />
          <Line x1="3" y1="10" x2="21" y2="10" {...common} />
          <Line x1="9" y1="4" x2="9" y2="20" {...common} />
        </Svg>
      );
    case 'eye':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" {...common} />
          <Circle cx="12" cy="12" r="3" {...common} />
        </Svg>
      );
    case 'eye-off':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" {...common} />
          <Path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" {...common} />
          <Path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" {...common} />
          <Line x1="2" y1="2" x2="22" y2="22" {...common} />
        </Svg>
      );
  }
}
