/** The login card of one shop (owner 2026-12-20, ADR-198): for a shopkeeper who changed his phone
 *  or laptop — his login number, the web address and the app, with the provider's services on the
 *  back. The server's page (`admin/logincard.py`); it never holds a password. */

import { IdCard } from 'lucide-react'
import ProviderDoc from './ProviderDoc'
import { SITE } from './AppLinkCard'

export default function LoginCard({ shopId }: { shopId: string }) {
  return <ProviderDoc base={`/api/v1/admin/shops/${shopId}/login-card`} name="login-card" title="lcard.title" hint="lcard.hint" note="lcard.note" help="admin.loginCard" icon={<IdCard size={18} />} extra={`&site=${encodeURIComponent(SITE)}`} file="login-card" />
}
