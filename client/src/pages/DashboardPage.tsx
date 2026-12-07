import { BookOpen, Link2, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import Button from "../components/Button";
import EmptyState from "../components/EmptyState";
import RecipeRail from "../components/RecipeRail";
import SearchField from "../components/SearchField";
import SectionHeader from "../components/SectionHeader";
import { useRecipeList } from "../hooks/useRecipes";
import { useShell } from "../hooks/useShell";
import { greetingFor } from "../lib/format";

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { openAddRecipe } = useShell();
  const [query, setQuery] = useState("");
  const [greeting] = useState(() => greetingFor(new Date().getHours()));
  const { data: recipes, isPending, isError, refetch } = useRecipeList();

  const sections = useMemo(() => {
    const all = recipes ?? [];
    const recent = [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 10);
    const favourites = all.filter((r) => r.isFavorite).slice(0, 10);
    const quick = all
      .filter((r) => r.totalTimeMinutes > 0 && r.totalTimeMinutes <= 30)
      .slice(0, 10);
    return { recent, favourites, quick };
  }, [recipes]);

  const firstName = user?.displayName.split(" ")[0] ?? "";

  return (
    <div className="mx-auto max-w-6xl px-safe pt-safe md:px-8">
      <header className="pt-6 pb-6 md:pt-10">
        <h1 className="font-display text-[clamp(2rem,6vw,3.25rem)] leading-[1.02] font-bold tracking-[-0.03em]">
          {greeting}
          {firstName && ","}
          {firstName && <span className="block text-muted">{firstName}.</span>}
        </h1>
        <form
          role="search"
          className="mt-6 max-w-xl"
          onSubmit={(e) => {
            e.preventDefault();
            const q = query.trim();
            navigate(q ? `/recipes?q=${encodeURIComponent(q)}` : "/recipes");
          }}
        >
          <SearchField
            label="Search your recipes"
            placeholder="Search your recipes"
            value={query}
            onChange={setQuery}
          />
        </form>
      </header>

      {isError && (
        <div role="alert" className="mb-8 rounded-2xl border border-line bg-card p-5">
          <p>Couldn't load your recipes.</p>
          <Button className="mt-3" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      )}

      {!isPending && !isError && recipes?.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="size-7" />}
          title="Start your recipe box"
          body="Import a recipe from any website or write down a family favourite. It'll be here whenever you're ready to cook."
          actions={
            <>
              <Button
                variant="primary"
                icon={<Link2 className="size-4.5" />}
                onClick={() => openAddRecipe()}
              >
                Import from a link
              </Button>
              <Button icon={<Plus className="size-4.5" />} onClick={() => navigate("/recipes/new")}>
                Write a recipe
              </Button>
            </>
          }
        />
      ) : (
        <div className="space-y-10">
          {(isPending || sections.favourites.length > 0) && (
            <section>
              <SectionHeader title="Favourites" to="/recipes?fav=1" />
              <RecipeRail recipes={recipes && sections.favourites} loading={isPending} />
            </section>
          )}
          {(isPending || sections.recent.length > 0) && (
            <section>
              <SectionHeader title="Recently added" to="/recipes" />
              <RecipeRail recipes={recipes && sections.recent} loading={isPending} />
            </section>
          )}
          {sections.quick.length > 0 && (
            <section>
              <SectionHeader title="Ready in 30 minutes" to="/recipes?maxTime=30" />
              <RecipeRail recipes={sections.quick} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
