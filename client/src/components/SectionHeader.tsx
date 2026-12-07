import { Link } from "react-router-dom";

export default function SectionHeader({
  title,
  to,
  linkLabel = "See all",
}: {
  title: string;
  to?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-3 flex items-end justify-between gap-4">
      <h2 className="text-xl font-semibold md:text-2xl">{title}</h2>
      {to && (
        <Link
          to={to}
          className="-mr-2 inline-flex min-h-11 items-center rounded-xl px-2 text-[0.9375rem] font-semibold text-accent"
        >
          {linkLabel}
        </Link>
      )}
    </div>
  );
}
