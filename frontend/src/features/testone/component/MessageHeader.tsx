import { PropsWithChildren } from 'react'

type MessageHeaderProps = {
  value: {
    Avatar: string
    Id: string
    Name: string
  }
  onClick?: () => void
} & PropsWithChildren

const MessageHeader = ({ value, children, onClick }: MessageHeaderProps) => {
  const avatar = value.Avatar ? (
    <img className="w-10 h-10 rounded-full" src={value.Avatar} alt="" />
  ) : (
    <div className="w-10 h-10 rounded-full bg-white"></div>
  )
  return (
    <section className="relative select-none flex flex-row justify-between items-center w-full shadow-md">
      <div className="flex flex-row gap-3 px-2 py-1">
        {onClick ? (
          <button
            type="button"
            className="flex items-center"
            aria-label={`查看 ${value.Name || value.Id} 的资料`}
            onClick={event => {
              event.stopPropagation()
              onClick()
            }}
          >
            {avatar}
          </button>
        ) : (
          <div className="flex items-center">{avatar}</div>
        )}
        <div className="flex flex-col justify-center">
          <div className="font-semibold ">{value.Name}</div>
          <div className="text-sm text-[var(--descriptionForeground)]">
            {value.Id}
          </div>
        </div>
      </div>
      <div>{children}</div>
    </section>
  )
}

export default MessageHeader
