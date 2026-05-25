import { useEffect, useState } from "react";
import { Bell, Check, CheckCheck, Info, AlertTriangle, CircleAlert, CircleCheck } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { listNotifications, markRead, markAllRead } from "@/lib/notifications.functions";
import { supabase } from "@/integrations/supabase/client";
import { formatDistanceToNow } from "date-fns";

const sevIcon = {
  info: Info,
  success: CircleCheck,
  warning: AlertTriangle,
  error: CircleAlert,
} as const;

const sevColor: Record<string, string> = {
  info: "text-primary",
  success: "text-success",
  warning: "text-warning",
  error: "text-destructive",
};

export function NotificationsBell({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const fetchList = useServerFn(listNotifications);
  const mark = useServerFn(markRead);
  const markAll = useServerFn(markAllRead);

  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => fetchList(),
    refetchInterval: 60_000,
  });

  useEffect(() => {
    const ch = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        () => qc.invalidateQueries({ queryKey: ["notifications"] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [userId, qc]);

  const items = data?.items ?? [];
  const unread = data?.unread ?? 0;

  const handleItemClick = async (id: string, read: boolean) => {
    if (!read) {
      await mark({ data: { ids: [id] } });
      qc.invalidateQueries({ queryKey: ["notifications"] });
    }
  };

  const handleMarkAll = async () => {
    await markAll();
    qc.invalidateQueries({ queryKey: ["notifications"] });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative h-9 w-9" aria-label="Notifications">
          <Bell className="size-4" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[360px] p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <span className="text-sm font-semibold">Notifications</span>
          {unread > 0 && (
            <Button size="sm" variant="ghost" onClick={handleMarkAll} className="h-7 gap-1 text-xs">
              <CheckCheck className="size-3" /> Mark all read
            </Button>
          )}
        </div>
        <ScrollArea className="max-h-[420px]">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">No notifications yet</div>
          ) : (
            <ul className="divide-y divide-border">
              {items.map((n: any) => {
                const Icon = sevIcon[n.severity as keyof typeof sevIcon] ?? Info;
                const isRead = !!n.read_at;
                const inner = (
                  <div className="flex items-start gap-3">
                    <Icon className={`mt-0.5 size-4 shrink-0 ${sevColor[n.severity] ?? "text-primary"}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className={`truncate text-sm ${isRead ? "font-normal text-muted-foreground" : "font-semibold"}`}>
                          {n.title}
                        </p>
                        {!isRead && <span className="size-1.5 shrink-0 rounded-full bg-primary" />}
                      </div>
                      {n.body && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{n.body}</p>}
                      <p className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                        {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                      </p>
                    </div>
                  </div>
                );
                return (
                  <li key={n.id} className={isRead ? "" : "bg-muted/30"}>
                    {n.link ? (
                      <Link
                        to={n.link}
                        onClick={() => {
                          handleItemClick(n.id, isRead);
                          setOpen(false);
                        }}
                        className="block px-3 py-3 hover:bg-muted/50"
                      >
                        {inner}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleItemClick(n.id, isRead)}
                        className="block w-full px-3 py-3 text-left hover:bg-muted/50"
                      >
                        {inner}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
