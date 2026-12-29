import type { SVGProps } from 'react'
export function SvgIcon(props: SVGProps<SVGSVGElement>) {
  const named = props['aria-label'] || props['aria-labelledby'] || props.role
  return (
    <svg focusable="false" aria-hidden={named ? undefined : true} {...props} />
  )
}
