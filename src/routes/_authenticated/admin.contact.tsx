import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { listContactSubmissions } from "@/lib/admin.functions";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { useState } from "react";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/_admin/contact")({
  component: AdminContactPage,
});

type Submission = {
  id: string;
  name: string;
  email: string;
  company: string | null;
  message: string;
  created_at: string;
};

function AdminContactPage() {
  const fetchList = useServerFn(listContactSubmissions);
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "contact"],
    queryFn: () => fetchList(),
  });
  const [open, setOpen] = useState<Submission | null>(null);

  if (isLoading) {
    return <div className="grid place-items-center py-20"><Loader2 className="size-6 animate-spin text-primary" /></div>;
  }
  if (!data || data.length === 0) {
    return <Card><CardContent className="py-16 text-center text-muted-foreground">No submissions yet.</CardContent></Card>;
  }

  return (
    <>
      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-muted/30">
              <tr className="text-left text-xs text-muted-foreground">
                <th className="px-4 py-2 font-medium">Date</th>
                <th className="px-4 py-2 font-medium">Name</th>
                <th className="px-4 py-2 font-medium">Email</th>
                <th className="px-4 py-2 font-medium">Company</th>
                <th className="px-4 py-2 font-medium">Message</th>
              </tr>
            </thead>
            <tbody>
              {data.map((s) => (
                <tr
                  key={s.id}
                  className="border-b border-border last:border-0 hover:bg-muted/40 cursor-pointer"
                  onClick={() => setOpen(s as Submission)}
                >
                  <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">{format(new Date(s.created_at), "MMM d, HH:mm")}</td>
                  <td className="px-4 py-3 font-medium">{s.name}</td>
                  <td className="px-4 py-3 text-muted-foreground">{s.email}</td>
                  <td className="px-4 py-3 text-muted-foreground">{s.company || "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground truncate max-w-[300px]">{s.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Sheet open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        <SheetContent className="sm:max-w-lg overflow-y-auto">
          {open && (
            <>
              <SheetHeader>
                <SheetTitle>{open.name}</SheetTitle>
                <SheetDescription>
                  {open.email} {open.company && `· ${open.company}`}
                  <br />
                  <span className="text-xs">{format(new Date(open.created_at), "PPpp")}</span>
                </SheetDescription>
              </SheetHeader>
              <div className="mt-6 space-y-4">
                <div className="whitespace-pre-wrap text-sm">{open.message}</div>
                <Button asChild>
                  <a href={`mailto:${open.email}?subject=Re: your message to Sendlyio`}>
                    <Mail className="size-4 mr-2" /> Reply via email
                  </a>
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
