import { WifiOff } from './Icons';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="px-4 py-2 bg-[#1B160A] border-b border-[#D4AF37]/40 text-[#F4DE96] text-xs font-medium flex items-center justify-center gap-2 shrink-0"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#E5C158] shrink-0" aria-hidden="true" />
      <span>Offline mode · Saved chats remain available locally</span>
    </div>
  );
}
