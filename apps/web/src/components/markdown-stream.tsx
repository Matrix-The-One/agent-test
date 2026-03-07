import { Streamdown } from 'streamdown'

type MarkdownStreamProps = {
  content: string
}

export function MarkdownStream({ content }: MarkdownStreamProps) {
  return (
    <div className="markdown-body text-sm">
      <Streamdown>{content}</Streamdown>
    </div>
  )
}
