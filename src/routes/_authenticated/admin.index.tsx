import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getAdminOverview } from "@/lib/admin.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, FileText, FileEdit, Mail, Users, ShieldCheck } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/_authenticated/_admin/")({
  component: AdminOverviewPage,
});

function AdminOverviewPage() {
  const fetchOverview = useServerFn(getAdminOverview);
  const router = useRouter();
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: () => fetchOverview(),
  });

  if (isLoading || !data) {
    return (
      <div className="grid place-items-center py-20">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  const stats = [
    { label: "Published posts", value: data.publishedPosts, icon: FileText },
    { label: "Drafts", value: data.draftPosts, icon: FileEdit },
    { label: "Contacts (7d)", value: data.contactsLast7Days, icon: Mail },
    { label: "Total users", value: data.totalUsers, icon: Users },
    { label: "Admins", value: data.adminCount, icon: ShieldCheck },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <s.icon className="size-4 text-muted-foreground" />
                <span className="text-2xl font-bold">{s.value}</span>
              </div>
              <p className="text-xs text-muted-foreground mt-2">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent contact submissions</CardTitle>
        </CardHeader>
        <CardContent>
          {data.recentContacts.length === 0 ? (
            <p className="text-sm text-muted-foreground">No submissions yet.</p>
          ) : (
            <div className="divide-y divide-border">
              {data.recentContacts.map((c) => (
                <button
                  key={c.id}
                  onClick={() => router.navigate({ to: "/admin/contact" })}
                  className="w-full text-left py-3 hover:bg-muted/40 px-2 rounded transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{c.name} · {c.email}</div>
                      {c.company && <div className="text-xs text-muted-foreground truncate">{c.company}</div>}
                      <p className="text-xs text-muted-foreground line-clamp-2 mt-1">{c.message}</p>
                    </div>
                    <span className="text-xs text-muted-foreground shrink-0">
                      {formatDistanceToNow(new Date(c.created_at), { addSuffix: true })}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
