import { Fragment } from 'react'

/**
 * «Жанов Ербол · 10 класс · ждёт 2 дня»: a line ends after a dot, and not inside «10 класс» while there is room. Only the
 * name in front may break: kept together, a long one would leave its last word alone on a line.
 */
export const Words = ({ text }: { text: string }) =>
  text.split(' · ').map((part, i, { length }) => {
    const words = i < length - 1 ? `${part}\u00a0·` : part
    return (
      <Fragment key={i}>
        {i > 0 && ' '}
        {i > 0 ? <span className="inline-block">{words}</span> : words}
      </Fragment>
    )
  })
