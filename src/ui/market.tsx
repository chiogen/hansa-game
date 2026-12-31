import grain from './grain.svg'
import lumber from './lumber.svg'
import { goods, type GoodId } from '../content/firstVoyage'

export const goodIcons = { grain, lumber }
export const goodIds = Object.keys(goods) as GoodId[]

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' })

export function GameDate({ date }: { date: string }) {
  return <time dateTime={date}>{dateFormat.format(new Date(date))}</time>
}
