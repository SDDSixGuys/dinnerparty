import { Compass, Download, Settings, Share, ShieldCheck, UserRound } from "lucide-react";
import type { ReactNode } from "react";
import PageHeader from "../components/PageHeader";
import { useBack } from "../hooks/useBack";
import { buttonClass } from "../lib/buttonStyles";
import { IOS_SHORTCUT_URL, isHomeScreenApp, isIOS } from "../lib/shortcut";

function Step({
  n,
  icon,
  title,
  children,
}: {
  n: number;
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-4 rounded-2xl border border-line bg-card p-4">
      <span
        className="grid size-10 shrink-0 place-items-center rounded-full bg-accent/15 font-display font-bold text-accent"
        aria-hidden
      >
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 font-semibold">
          <span className="text-accent" aria-hidden>
            {icon}
          </span>
          {title}
        </p>
        <div className="mt-1 text-[0.9375rem] text-muted">{children}</div>
      </div>
    </li>
  );
}

/** "Menu path" chips, so Settings directions scan at a glance on a phone. */
function Path({ items }: { items: string[] }) {
  return (
    <span className="mt-2 flex flex-wrap items-center gap-1 text-sm text-fg">
      {items.map((item, i) => (
        <span key={item} className="flex items-center gap-1">
          {i > 0 && (
            <span className="text-muted" aria-hidden>
              ›
            </span>
          )}
          <span className="rounded-lg bg-fg/8 px-2 py-0.5 font-medium">{item}</span>
        </span>
      ))}
    </span>
  );
}

export default function ShortcutGuidePage() {
  const back = useBack("/settings");
  const ios = isIOS();
  const homeScreen = isHomeScreenApp();

  return (
    <>
      <PageHeader title="iPhone Shortcut" onBack={back} />
      <div className="mx-auto max-w-2xl px-safe pb-12 md:px-8">
        <p className="text-muted">
          Save a recipe from any website in two taps. It works even on sites that block our link
          importer, because Safari has already loaded the page for you.
        </p>

        {!ios && (
          <p className="mt-4 rounded-2xl border border-line bg-card p-4 text-sm">
            The Shortcut runs on <strong>iPhone and iPad</strong>. Open this page on your phone to
            set it up. On other devices you can still import from a link or a PDF.
          </p>
        )}

        <a
          href={IOS_SHORTCUT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClass("primary", "lg", "mt-6 w-full")}
        >
          <Download className="size-5" aria-hidden />
          Get the Shortcut
        </a>

        <section className="mt-10" aria-labelledby="setup-heading">
          <h2 id="setup-heading" className="text-2xl font-semibold">
            Set up (once)
          </h2>
          <ol className="mt-4 space-y-3">
            <Step n={1} icon={<Download className="size-4.5" />} title="Add the Shortcut">
              Tap <strong className="text-fg">Get the Shortcut</strong> above, then{" "}
              <strong className="text-fg">Add Shortcut</strong>.
            </Step>
            <Step n={2} icon={<Settings className="size-4.5" />} title="Allow it to read pages">
              iPhone needs permission for Shortcuts to read a recipe page. In the Settings app:
              <Path items={["Apps", "Shortcuts", "Advanced", "Allow Running Scripts"]} />
            </Step>
            <Step n={3} icon={<UserRound className="size-4.5" />} title="Sign in using Safari">
              Open <strong className="text-fg">www.dinnerparty.us</strong> in Safari and sign in.
              {homeScreen
                ? " You're using the home-screen app, which has its own sign-in, so do this once in Safari too."
                : " If you use DinnerParty from your home screen, sign in once in Safari as well."}
            </Step>
          </ol>
        </section>

        <section className="mt-10" aria-labelledby="use-heading">
          <h2 id="use-heading" className="text-2xl font-semibold">
            Save a recipe
          </h2>
          <ol className="mt-4 space-y-3">
            <Step n={1} icon={<Compass className="size-4.5" />} title="Open the recipe in Safari">
              Any recipe site works.
            </Step>
            <Step n={2} icon={<Share className="size-4.5" />} title="Tap Share">
              Then choose <strong className="text-fg">Save to DinnerParty</strong>. You may need to
              scroll down to find it.
            </Step>
            <Step n={3} icon={<ShieldCheck className="size-4.5" />} title="Allow the site">
              The first time on each site, iPhone asks to let the Shortcut read it. Tap{" "}
              <strong className="text-fg">Allow</strong>.
            </Step>
            <Step n={4} icon={<Download className="size-4.5" />} title="Save it">
              DinnerParty opens with the recipe. Tap{" "}
              <strong className="text-fg">Save to my recipes</strong>.
            </Step>
          </ol>
        </section>

        <section className="mt-10" aria-labelledby="help-heading">
          <h2 id="help-heading" className="text-2xl font-semibold">
            Not working?
          </h2>
          <div className="mt-4 divide-y divide-line rounded-2xl border border-line bg-card">
            {[
              {
                q: "It's not in my Share menu",
                a: "Make sure the page is open in Safari. Apps like Instagram and TikTok use their own browser: tap ••• and choose Open in Safari first. To keep it handy, tap Edit Actions at the bottom of the Share menu and add it to Favorites.",
              },
              {
                q: "It says scripts aren't allowed",
                a: "Turn on Allow Running Scripts (setup step 2).",
              },
              {
                q: "DinnerParty asks me to sign in",
                a: "Sign in, and the import will continue. Signing in once in Safari stops this happening again.",
              },
              {
                q: "It says I've used my AI imports for this hour",
                a: "Pages without built-in recipe data are read by our AI, which is limited to a few per hour. Most big recipe sites don't need it. Try again after the time shown.",
              },
            ].map(({ q, a }) => (
              <details key={q} className="group p-4">
                <summary className="flex min-h-8 cursor-pointer list-none items-center [&::-webkit-details-marker]:hidden justify-between gap-3 font-semibold">
                  {q}
                  <span
                    className="text-xl leading-none text-muted transition-transform group-open:rotate-45"
                    aria-hidden
                  >
                    +
                  </span>
                </summary>
                <p className="mt-2 text-[0.9375rem] text-muted">{a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
