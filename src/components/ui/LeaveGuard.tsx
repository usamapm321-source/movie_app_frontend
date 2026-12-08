import { useContext, useEffect } from 'react'
import { UNSAFE_DataRouterContext, useBlocker } from 'react-router-dom'
import { ConfirmDialog } from './Dialog'

interface LeaveGuardProps {
  when: boolean
  message?: string
}

/**
 * Warns before leaving with unsaved changes: the browser's prompt for reloads/closing the tab, and a dialog for
 * links inside the app. In-app blocking needs a data router (the app's createBrowserRouter); under a plain
 * router (tests) only the beforeunload prompt is active.
 */
export function LeaveGuard({ when, message = 'Your changes have not been saved. Leave this page and lose them?' }: LeaveGuardProps) {
  useEffect(() => {
    if (!when) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [when])

  const dataRouter = useContext(UNSAFE_DataRouterContext)
  return dataRouter ? <InAppGuard when={when} message={message} /> : null
}

function InAppGuard({ when, message }: { when: boolean; message: string }) {
  // Only real page changes: query-string updates (filters, tabs) on the same page are fine
  const blocker = useBlocker(({ currentLocation, nextLocation }) => when && currentLocation.pathname !== nextLocation.pathname)
  return (
    <ConfirmDialog
      open={blocker.state === 'blocked'}
      title="Leave without saving?"
      description={message}
      confirmLabel="Leave page"
      onConfirm={() => blocker.proceed?.()}
      onCancel={() => blocker.reset?.()}
    />
  )
}
