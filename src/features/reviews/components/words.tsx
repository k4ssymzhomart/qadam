import { Fragment } from 'react'

/** «Жанов Ербол · 10 класс · ждёт 2 дня»: a line ends after a dot, and not inside «10 класс» while there is room. */
export const Words = ({ text }: { text: string }) =>
  text.split(' · ').map((part, i, { length }) => (
    <Fragment key={i}>
      {i > 0 && ' '}
      <span className="inline-block">{i < length - 1 ? `${part}\u00a0·` : part}</span>
    </Fragment>
  ))
