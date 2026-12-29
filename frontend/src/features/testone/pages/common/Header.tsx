import { NavActions } from './NavActions'

const Header = ({ view }: { view: string }) => {
  return (
    <header className="flex justify-between  px-4 py-2">
      <div className="flex items-center">
        <div>ALemonTestOne</div>
        <span role="status" className="ml-2 truncate text-xs opacity-75">
          {view}
        </span>
      </div>
      <NavActions autoTooltipPlacement="bottom" />
    </header>
  )
}

export default Header
