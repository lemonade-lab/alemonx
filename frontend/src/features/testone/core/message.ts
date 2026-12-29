import { toast } from 'sonner'

export const Message = {
  info: (text: string) => {
    toast.info(text, { id: `testone-info-${text}`, duration: 5000 })
  },
  error: (text: string) => {
    toast.error(text, { id: `testone-error-${text}`, duration: 10000 })
  },
  success: (text: string) => {
    toast.success(text, { id: `testone-success-${text}`, duration: 4000 })
  },
  warning: (text: string) => {
    toast.warning(text, { id: `testone-warning-${text}`, duration: 8000 })
  }
}
