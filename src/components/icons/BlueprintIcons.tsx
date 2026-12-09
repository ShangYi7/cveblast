import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function baseProps(size: number, props: SVGProps<SVGSVGElement>): SVGProps<SVGSVGElement> {
  return {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    ...props,
  };
}

/**
 * 原創幾何品牌標誌：兩條脆弱傳導流在右側遇斷點轉為松綠安全線，呼應「切斷供應鏈漏洞鏈」
 */
export function BrandMarkIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="1.5" y="1.5" width="21" height="21" rx="5" fill="#FCFBF8" stroke="#DDD9CF" strokeWidth="1.2" />
      <circle cx="6.2" cy="12" r="2.2" fill="#15171A" />
      <path d="M8.4 12 C 11 12, 11.4 7.5, 14 7.5" stroke="#C2302A" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M14 7.5 H 18" stroke="#1C6B4A" strokeWidth="1.7" strokeDasharray="2.2 2" strokeLinecap="round" />
      <path d="M8.4 12 C 11 12, 11.4 16.5, 14.5 16.5 H 17.8" stroke="#0F4C81" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="14" cy="7.5" r="1.9" fill="#FCFBF8" stroke="#B86B11" strokeWidth="1.5" />
    </svg>
  );
}

export function SearchIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5L14 14" />
    </svg>
  );
}

export function UploadIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M8 10.5V2.5" />
      <path d="M4.8 5.7L8 2.5l3.2 3.2" />
      <path d="M2.5 11v2a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-2" />
    </svg>
  );
}

export function CloseIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
    </svg>
  );
}

export function PlusIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M8 3.2v9.6M3.2 8h9.6" />
    </svg>
  );
}

export function MinusIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M3.2 8h9.6" />
    </svg>
  );
}

export function FitIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M2.5 5.5v-3h3M10.5 2.5h3v3M13.5 10.5v3h-3M5.5 13.5h-3v-3" />
    </svg>
  );
}

export function RefreshIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M13 8a5 5 0 1 1-1.3-3.4" />
      <path d="M13 2.5v2.6h-2.6" />
    </svg>
  );
}

export function ExternalLinkIcon({ size = 13, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M9.5 2.5h4v4" />
      <path d="M13.5 2.5L7.5 8.5" />
      <path d="M12 9v3.5a1 1 0 0 1-1 1h-7.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1H7" />
    </svg>
  );
}

export function CopyIcon({ size = 13, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.3" />
      <path d="M3.5 10.5H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1h6.5a1 1 0 0 1 1 1v.5" />
    </svg>
  );
}

export function CheckIcon({ size = 13, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M3 8.3l3.1 3.2L13 4.5" />
    </svg>
  );
}

export function ShieldIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M8 2l5 2v3.7c0 3.1-2.1 5.4-5 6.3-2.9-.9-5-3.2-5-6.3V4l5-2z" />
    </svg>
  );
}

export function AlertTriangleIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M8 2.4L14 13H2L8 2.4z" />
      <path d="M8 6.4v3.2" />
      <circle cx="8" cy="11.3" r="0.5" fill="currentColor" />
    </svg>
  );
}

export function PanelRightIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
      <path d="M10 2.5v11" />
    </svg>
  );
}

export function PanelLeftIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
      <path d="M6 2.5v11" />
    </svg>
  );
}

export function ChevronRightIcon({ size = 12, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M6 3.5L10.5 8 6 12.5" />
    </svg>
  );
}
