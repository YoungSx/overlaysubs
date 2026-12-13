import { Toaster } from "@/components/ui/sonner"
import { toast } from "sonner"
import { AppShell } from "@/components/app-shell"
import { TermsGate } from "@/components/terms-gate"
import { SettingsProvider, useStore, type ToastApi } from "@/app/store"
import type { Snapshot } from "@/lib/types"

const toastApi: ToastApi = {
  success: (message) => toast.success(message),
  error: (message) => toast.error(message, { duration: 7000 }),
  warning: (message) => toast.warning(message, { duration: 7000 }),
}

/** Reads the live snapshot, so accepting the terms swaps the gate for the shell in place. */
function Root() {
  const { snapshot } = useStore()
  return snapshot.terms_accepted ? <AppShell /> : <TermsGate />
}

export function App({ initial }: { initial: Snapshot }) {
  return (
    <SettingsProvider snapshot={initial} toastApi={toastApi}>
      <Toaster position="bottom-right" closeButton richColors duration={2600} />
      <Root />
    </SettingsProvider>
  )
}
