// @ts-nocheck
// Step 11A: Privacy Policy and Terms links open a pop-up window. The wording below is a PLACEHOLDER (no legal terms
// have been written yet). Replace the paragraphs with your real, professionally checked text; nothing else needs to change.
// Step 20: the footer follows the spacing, typography and design rules (SF fonts come from index.css):
// 8 inside a group, 24 between groups, one 16 side margin, 44px touch targets for the legal links, three text contrast levels,
// the footer is the Primary surface, accent (lime) only on the icons and hover.
import { useState } from "react";
import { Clock, MapPin, Phone } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const LEGAL_TEXT = {
  privacy: {
    title: "Privacy Policy",
    paragraphs: [
      "Our Privacy Policy is being prepared and will be published here soon.",
      "If you have a question about how VEYNS handles your information, please contact us using the details in the footer.",
    ],
  },
  terms: {
    title: "Terms",
    paragraphs: [
      "Our Terms are being prepared and will be published here soon.",
      "If you have a question about ordering with VEYNS, please contact us using the details in the footer.",
    ],
  },
};

// Small uppercase label: a little extra letter spacing, lowest contrast of the headings.
const LABEL = "text-xs font-semibold uppercase tracking-[0.08em] text-emerald-300/70";

export function SiteFooter() {
  const [legal, setLegal] = useState<"privacy" | "terms" | null>(null);
  const legalLinkClass =
    "inline-flex min-h-11 items-center px-3 font-compact text-xs text-emerald-100/70 underline-offset-4 transition-colors hover:text-lime-400 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white";

  return (
    <footer className="mt-16 border-t border-white/5 bg-surface-primary text-white">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-12 sm:grid-cols-3">
        <div className="space-y-2">
          <p className="font-display text-xl font-semibold leading-none tracking-[-0.02em] text-white">VEYNS<span className="text-lime-400">.</span></p>
          <p className="max-w-xs text-sm leading-relaxed text-emerald-100/70">
            Filipino comfort food, cooked slow and served warm.
          </p>
        </div>
        <div className="space-y-2">
          <p className={LABEL}>Visit us</p>
          <p className="flex items-start gap-2 text-sm leading-relaxed text-emerald-100/70">
            <MapPin className="mt-0.5 size-4 shrink-0 text-lime-400" /> Julio B. Alinsug, Basak, Mandaue City, Cebu 6014
          </p>
          <p className="flex items-center gap-2 text-sm text-emerald-100/70">
            <Phone className="size-4 shrink-0 text-lime-400" /> <span className="font-mono">(032) 123-4567</span>
          </p>
        </div>
        <div className="space-y-2">
          <p className={LABEL}>Opening hours</p>
          <p className="flex items-center gap-2 text-sm text-emerald-100/70">
            <Clock className="size-4 shrink-0 text-lime-400" /> <span className="font-mono">Tue–Sun, 10:00 AM – 10:00 PM</span>
          </p>
          <p className="pl-6 text-sm text-emerald-100/50">Closed on Mondays</p>
        </div>
      </div>
      <div className="border-t border-white/5 px-4 py-6 text-center">
        <p className="font-compact text-xs text-emerald-100/50">© {new Date().getFullYear()} VEYNS. All rights reserved.</p>
        <p className="mt-2 flex items-center justify-center gap-2">
          <button type="button" onClick={() => setLegal("privacy")} className={legalLinkClass}>
            Privacy Policy
          </button>
          <span aria-hidden="true" className="text-emerald-100/30">•</span>
          <button type="button" onClick={() => setLegal("terms")} className={legalLinkClass}>
            Terms
          </button>
        </p>
      </div>

      <Dialog open={legal !== null} onOpenChange={(isOpen) => { if (!isOpen) setLegal(null); }}>
        <DialogContent className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-emerald-900/80 bg-surface-base p-6 text-white shadow-2xl">
          {legal && (
            <>
              <DialogTitle className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-white">
                {LEGAL_TEXT[legal].title}
              </DialogTitle>
              <DialogDescription className="sr-only">{LEGAL_TEXT[legal].title} of VEYNS</DialogDescription>
              <div className="space-y-2 text-sm leading-relaxed text-emerald-100/80">
                {LEGAL_TEXT[legal].paragraphs.map((text, i) => (
                  <p key={i}>{text}</p>
                ))}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </footer>
  );
}

export default SiteFooter;
