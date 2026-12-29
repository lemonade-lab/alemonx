import { type ReactNode } from 'react'
import { DeferredMarkdown } from './DeferredMarkdown'

export function MarkdownPage({ markdown }: { markdown: string }) {
  return (
    <article className="markdown-page">
      <DeferredMarkdown
        options={{
          forceBlock: true,
          overrides: {
            a: {
              component: ({
                href,
                children,
                ...props
              }: {
                href?: string
                children?: ReactNode
              }) => (
                <a href={href} target="_blank" rel="noreferrer" {...props}>
                  {children}
                </a>
              )
            }
          }
        }}
      >
        {markdown}
      </DeferredMarkdown>
    </article>
  )
}
