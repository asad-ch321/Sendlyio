import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Send, Loader2, ArrowRight, Trash2, Sparkles } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";


type Campaign = {
  id: string;
  name: string;
  status: string;
  created_at: string;
  daily_send_limit: number | null;
  agent_managed?: boolean;
};

export const Route = createFileRoute("/_authenticated/campaigns/")({
  component: CampaignsPage,
});

function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("campaigns")
      .select("id, name, status, created_at, daily_send_limit, agent_managed")
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    setCampaigns((data as Campaign[]) ?? []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const remove = async (c: Campaign) => {
    await supabase.from("sequences").delete().eq("campaign_id", c.id);
    await supabase.from("emails").delete().eq("campaign_id", c.id);
    await supabase.from("leads").delete().eq("campaign_id", c.id);
    const { error } = await supabase.from("campaigns").delete().eq("id", c.id);
    if (error) { toast.error(error.message); return; }
    toast.success(`Deleted "${c.name}"`);
    setCampaigns((prev) => prev.filter((x) => x.id !== c.id));
  };

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Campaigns</h1>
          <p className="mt-1 text-muted-foreground">Design AI-powered outreach sequences.</p>
        </div>
        <Button asChild className="gradient-primary text-white">
          <Link to="/campaigns/new">
            <Plus className="mr-2 size-4" />New campaign
          </Link>
        </Button>
      </div>


      <div className="mt-8">
        {loading ? (
          <div className="glass rounded-2xl p-12 text-center"><Loader2 className="mx-auto size-6 animate-spin text-primary" /></div>
        ) : campaigns.length === 0 ? (
          <div className="glass rounded-2xl p-12 text-center">
            <Send className="mx-auto size-10 text-primary" />
            <h3 className="mt-4 text-lg font-semibold">No campaigns yet</h3>
            <p className="mt-1 text-sm text-muted-foreground">Create your first campaign to start sending.</p>
            <div className="mt-5 flex justify-center">
              <Button asChild className="gradient-primary text-white">
                <Link to="/campaigns/new"><Plus className="mr-2 size-4" />New campaign</Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {campaigns.map((c) => (
              <div key={c.id} className="glass relative rounded-2xl p-5 transition hover:shadow-elegant">
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="absolute right-2 top-2 size-8 text-muted-foreground hover:text-destructive"
                      aria-label="Delete campaign"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete "{c.name}"?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This will permanently delete the campaign along with its sequence steps, leads, and email history. This action cannot be undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() => remove(c)}
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      >
                        Delete
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                <Link to="/campaigns/$id" params={{ id: c.id }} className="block pr-8">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold">{c.name}</h3>
                    {c.agent_managed && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                        <Sparkles className="size-3" /> AI
                      </span>
                    )}
                  </div>
                  <Badge variant={c.status === "active" ? "default" : "secondary"} className="mt-2">{c.status}</Badge>
                  <p className="mt-3 text-xs text-muted-foreground font-mono">
                    Limit {c.daily_send_limit}/day · {new Date(c.created_at).toLocaleDateString()}
                  </p>
                  <div className="mt-4 flex items-center text-sm text-primary">
                    Open <ArrowRight className="ml-1 size-4" />
                  </div>
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
