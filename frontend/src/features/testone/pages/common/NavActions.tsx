import {
  QuestionCircleIcon,
  SettingIcon,
  TagIcon,
  TagsIcon
} from '../../../../components/icons'
import { setTab } from '@testone/store/slices/chatSlice'

import { Tooltip } from '@testone/ui/Tooltip'

interface NavActionsProps {
  autoTooltipPlacement?:
    | 'top'
    | 'bottom'
    | 'left'
    | 'right'
    | 'topright'
    | 'topleft'
    | 'bottomright'
    | 'bottomleft'
  className?: string
}

export const NavActions = ({
  autoTooltipPlacement = 'top',
  className
}: NavActionsProps) => {
  const onGotab = setTab

  const vt = (txt: string) => (
    <span
      style={{
        writingMode: 'vertical-rl',
        textOrientation: 'upright',
        lineHeight: 1.2,
        display: 'inline-block'
      }}
    >
      {txt}
    </span>
  )

  return (
    <div className={'flex gap-3 justify-end items-center ' + (className || '')}>
      <Tooltip placement={autoTooltipPlacement} content={vt('群聊')}>
        <button
          type="button"
          aria-label="群聊"
          className="cursor-pointer"
          onClick={() => onGotab('group')}
        >
          <TagsIcon />
        </button>
      </Tooltip>
      <Tooltip placement={autoTooltipPlacement} content={vt('私聊')}>
        <button
          type="button"
          aria-label="私聊"
          className="cursor-pointer"
          onClick={() => onGotab('private')}
        >
          <TagIcon />
        </button>
      </Tooltip>
      <Tooltip placement={autoTooltipPlacement} content={vt('配置')}>
        <button
          type="button"
          aria-label="配置"
          className="cursor-pointer"
          onClick={() => setTab('config')}
        >
          <SettingIcon />
        </button>
      </Tooltip>
      <Tooltip placement={autoTooltipPlacement} content={vt('帮助')}>
        <button
          type="button"
          aria-label="帮助"
          className="cursor-pointer"
          onClick={() => setTab('help')}
        >
          <QuestionCircleIcon />
        </button>
      </Tooltip>
    </div>
  )
}

export default NavActions
