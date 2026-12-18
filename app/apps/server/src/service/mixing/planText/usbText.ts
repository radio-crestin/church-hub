import { type PlanText, text } from './planText'

/** "USB 12", "USB 13-14" */
export function usbText(usbs: number[]): PlanText {
  return text('label.usb', { list: usbs.join('-') })
}
