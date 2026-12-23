import { toast } from 'sonner'

export async function withNotification(action, { loading, success }) {
  const toastId = toast.loading(loading)

  try {
    const result = await action()
    toast.success(success, { id: toastId })
    return result
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : 'The request could not be completed.'
    toast.error(message, { id: toastId })
    throw error
  }
}
