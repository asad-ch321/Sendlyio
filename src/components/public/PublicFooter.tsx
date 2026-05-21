import { Link } from "@tanstack/react-router";
import logoUrl from "@/assets/sendlyio-logo.png";

export function PublicFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="border-t border-border/40 bg-background/40">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-5">
          <div className="md:col-span-2">
            <Link to="/" className="inline-flex items-center">
              <img src={logoUrl} alt="Sendlyio" className="h-7 w-auto" />
            </Link>
            <p className="mt-4 max-w-sm text-sm text-muted-foreground">
              AI-native cold email outreach that actually replies. Connect unlimited inboxes, personalize at scale, and book meetings on autopilot.
            </p>
          </div>

          <div>
            <div className="text-sm font-semibold">Product</div>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li><Link to="/features" className="hover:text-foreground">Features</Link></li>
              <li><Link to="/pricing" className="hover:text-foreground">Pricing</Link></li>
              <li><Link to="/integrations" className="hover:text-foreground">Integrations</Link></li>
              <li><Link to="/blog" className="hover:text-foreground">Blog</Link></li>
            </ul>
          </div>

          <div>
            <div className="text-sm font-semibold">Compare</div>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li><Link to="/vs/instantly" className="hover:text-foreground">vs Instantly</Link></li>
              <li><Link to="/vs/smartlead" className="hover:text-foreground">vs Smartlead</Link></li>
              <li><Link to="/vs/lemlist" className="hover:text-foreground">vs Lemlist</Link></li>
            </ul>
          </div>

          <div>
            <div className="text-sm font-semibold">Company</div>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li><Link to="/contact" className="hover:text-foreground">Contact</Link></li>
              <li><Link to="/partners" className="hover:text-foreground">Partners</Link></li>
              <li><Link to="/privacy" className="hover:text-foreground">Privacy</Link></li>
              <li><Link to="/terms" className="hover:text-foreground">Terms</Link></li>
              <li><Link to="/refund-policy" className="hover:text-foreground">Refund Policy</Link></li>
              <li><Link to="/anti-spam-policy" className="hover:text-foreground">Anti-Spam Policy</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-border/40 pt-6 text-xs text-muted-foreground md:flex-row md:items-center">
          <div>© {year} Sendlyio. All rights reserved.</div>
          <div>Made for senders who want replies, not bounces.</div>
        </div>
      </div>
    </footer>
  );
}
