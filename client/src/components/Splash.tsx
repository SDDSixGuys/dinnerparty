import Logo from "./Logo";

export default function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center bg-bg" aria-busy="true" aria-label="Loading">
      <Logo className="size-14 animate-pulse text-fg/80" />
    </div>
  );
}
