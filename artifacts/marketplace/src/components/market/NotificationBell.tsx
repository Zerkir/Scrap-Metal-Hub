import { useState } from "react";
import { useGetMyNotifications, useMarkNotificationRead, getGetMyNotificationsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Bell } from "lucide-react";
import { formatDate } from "@/lib/format";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export function NotificationBell() {
  const queryClient = useQueryClient();
  const { data: notifications } = useGetMyNotifications({ query: { refetchInterval: 30_000 } as any });
  const markRead = useMarkNotificationRead();
  const [open, setOpen] = useState(false);

  const unreadCount = (notifications ?? []).filter((n) => !n.read).length;

  const handleMarkRead = (id: number) => {
    markRead.mutate({ id }, { onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetMyNotificationsQueryKey() }) });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="relative rounded-none h-9 w-9 p-0">
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 bg-destructive text-destructive-foreground text-[9px] font-mono rounded-full h-4 w-4 flex items-center justify-center">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 rounded-none border-border p-0" align="end">
        <div className="border-b border-border px-3 py-2 font-mono text-xs uppercase tracking-wider text-muted-foreground">
          Notifications
        </div>
        <div className="max-h-80 overflow-y-auto">
          {!notifications || notifications.length === 0 ? (
            <div className="p-4 text-center text-xs text-muted-foreground font-mono">NO NOTIFICATIONS</div>
          ) : (
            notifications.map((n) => (
              <button
                key={n.id}
                onClick={() => handleMarkRead(n.id)}
                className={`w-full text-left px-3 py-2.5 border-b border-border/50 hover:bg-sidebar/50 transition-colors ${n.read ? "opacity-60" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium">{n.title}</span>
                  {!n.read && <span className="h-2 w-2 rounded-full bg-primary shrink-0 mt-1" />}
                </div>
                <p className="text-xs text-muted-foreground mt-1">{n.message}</p>
                <p className="text-[10px] text-muted-foreground font-mono mt-1">{formatDate(n.createdAt)}</p>
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
