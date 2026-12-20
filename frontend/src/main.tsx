import React from 'react'
import ReactDOM from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { QueryClient } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import '@/i18n'
import '@/index.css'
import '@/lib/theme'
import { router } from '@/app/router'
import { isUnlocked } from '@/lib/privacy'
import BusyOverlay from '@/components/BusyOverlay'
import Toasts from '@/components/Toasts'
import { WaHost } from '@/components/WaShare'
import UpdateNotice from '@/components/UpdateNotice'
import OfflineStart from '@/components/OfflineStart'
import { OFFLINE_APP } from '@/lib/localServer'

// offline mode (owner 2026-10-29): what was loaded stays on the phone for a day, so stock, khata and
// the sale screen open without the internet; documents made offline wait in lib/offline.ts.
const DAY = 24 * 60 * 60 * 1000
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000, gcTime: DAY },
    mutations: { networkMode: 'always' },
  },
})
const persister = createSyncStoragePersister({ storage: window.localStorage, key: 'mobileshop.cache', throttleTime: 500 })

const app = (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{ persister, maxAge: DAY, buster: 'v1', dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.status === 'success' && !isUnlocked() } }}
      // what came back from storage is shown at once but is old: refetch it when there is a connection
      onSuccess={() => { void queryClient.invalidateQueries() }}
    >
      <RouterProvider router={router} />
      {/* ADR-152: "please wait" while a file is made, and the short "done" messages — on every screen */}
      <UpdateNotice />
      <BusyOverlay />
      <Toasts />
      <WaHost />
    </PersistQueryClientProvider>
)

ReactDOM.createRoot(document.getElementById('root')!).render(
  // the offline Android app (ADR-196) first waits for the server inside the app; nothing else does
  <React.StrictMode>{OFFLINE_APP ? <OfflineStart>{app}</OfflineStart> : app}</React.StrictMode>,
)
