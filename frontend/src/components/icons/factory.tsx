import { SvgIcon } from './SvgIcon'
import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number | string }
export type WorkbenchIcon = (props: IconProps) => React.JSX.Element

// 工作台默认 24px，测试台内联图标沿用文字字号。
export function icon(
  name: string,
  path: string,
  inline = false
): WorkbenchIcon {
  return function Icon({
    size = inline ? '1em' : 24,
    width = size,
    height = size,
    strokeWidth = inline ? 1.75 : 2,
    children,
    ...props
  }) {
    return (
      <SvgIcon
        xmlns="http://www.w3.org/2000/svg"
        data-icon={name}
        viewBox="0 0 24 24"
        width={width}
        height={height}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        {...props}
      >
        <path d={path} />
        {children}
      </SvgIcon>
    )
  }
}
