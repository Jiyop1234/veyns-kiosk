import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import "./splash-screen.css";

/* ------------------------------------------------------------------ */
/*  VEYNS splash screen                                               */
/*  Sequence: logo pops up -> logo goes down -> "Eat." -> "Drink." -> */
/*  "Chill." -> "Tambay." (each pops up, then goes down) -> the whole */
/*  overlay fades out and the page underneath (login) is revealed.    */
/* ------------------------------------------------------------------ */

// Set to true if the splash should play only once per browser tab.
const PLAY_ONCE_PER_SESSION = false;
const SESSION_KEY = "veyns-splash-seen";

// How long the final fade-out to the login page takes.
const FADE_MS = 600;

type Item = {
  text: string;
  kind: "logo" | "word";
  riseMs: number; // pop-up time
  holdMs: number; // time it stays visible
  sinkMs: number; // time to go back down
};

// Logo pops up (slower rise), stays, then goes down.
const LOGO = { kind: "logo" as const, riseMs: 1100, holdMs: 900, sinkMs: 450 };
// Words do not move: each one just appears, stays holdMs, then the next replaces it.
const WORD = { kind: "word" as const, riseMs: 0, holdMs: 650, sinkMs: 0 };

const ITEMS: Item[] = [
  { text: "veyns", ...LOGO },
  { text: "Eat.", ...WORD },
  { text: "Drink.", ...WORD },
  { text: "Chill.", ...WORD },
  { text: "Tambay.", ...WORD },
];

function SplashScreen({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<"in" | "out">("in");
  const [fading, setFading] = useState(false);

  // Keep the latest onDone without restarting the timers on re-render.
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const item = ITEMS[index];

  useEffect(() => {
    if (fading) {
      const t = window.setTimeout(() => onDoneRef.current(), FADE_MS);
      return () => window.clearTimeout(t);
    }

    const wait = phase === "in" ? item.riseMs + item.holdMs : item.sinkMs;
    const t = window.setTimeout(() => {
      if (phase === "in" && item.kind === "logo") {
        setPhase("out");
      } else if (index < ITEMS.length - 1) {
        setIndex(index + 1);
        setPhase("in");
      } else {
        setFading(true);
      }
    }, wait);

    return () => window.clearTimeout(t);
  }, [index, phase, fading, item]);

  const overlayStyle = { "--fade-ms": `${FADE_MS}ms` } as CSSProperties;
  const textStyle = {
    "--rise-ms": `${item.riseMs}ms`,
    "--sink-ms": `${item.sinkMs}ms`,
  } as CSSProperties;

  return (
    <div
      className={`splash${fading ? " is-fading" : ""}`}
      style={overlayStyle}
      role="status"
      aria-label="Loading VEYNS"
    >
      <div className={`splash-mask splash-${item.kind}`}>
        {/* key remounts the span so the pop-up animation restarts per item */}
        <span key={index} className={`splash-text ${item.kind === "word" ? "static" : phase}`} style={textStyle}>
          {item.text}
        </span>
      </div>
    </div>
  );
}

function shouldSkipSplash(): boolean {
  try {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
    if (PLAY_ONCE_PER_SESSION && sessionStorage.getItem(SESSION_KEY)) return true;
  } catch {
    /* ignore: storage or matchMedia unavailable */
  }
  return false;
}

/** Wrap the app with this. Children render underneath the splash, so the
 *  login page is already there and simply fades in when the splash fades out. */
export function SplashGate({ children }: { children: ReactNode }) {
  const [done, setDone] = useState<boolean>(() => shouldSkipSplash());

  const finish = () => {
    if (PLAY_ONCE_PER_SESSION) {
      try {
        sessionStorage.setItem(SESSION_KEY, "1");
      } catch {
        /* ignore */
      }
    }
    setDone(true);
  };

  return (
    <>
      {children}
      {!done && <SplashScreen onDone={finish} />}
    </>
  );
}

export default SplashScreen;
