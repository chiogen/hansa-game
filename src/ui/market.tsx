import logs from './logs.svg'
import cloth from './cloth.svg'
import grain from './grain.svg'
import lumber from './lumber.svg'
import salt from './salt.svg'

export const goodIcons = { grain, lumber, salt, logs, cloth }
export { goodIds } from '../content/firstVoyage'

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' })

export function GameDate({ date }: { date: string }) {
  return <time dateTime={date}>{dateFormat.format(new Date(date))}</time>
}
