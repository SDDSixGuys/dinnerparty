import { Plus } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import toast from "react-hot-toast";
import type { Difficulty, RecipeInput } from "../../api/recipes";
import { uploadApiClient } from "../../api/uploads";
import { useFolders } from "../../hooks/useFolders";
import { errorMessage } from "../../lib/errors";
import { INPUT_CLASS, TEXTAREA_CLASS } from "../../lib/inputStyles";
import { COURSE_OPTIONS, CUISINE_OPTIONS, toggleIn } from "../../lib/recipeFilters";
import Button from "../Button";
import Field from "../Field";
import FolderChecklist from "../FolderChecklist";
import PageHeader from "../PageHeader";
import SegmentedControl from "../SegmentedControl";
import IngredientRow from "./IngredientRow";
import PhotoField from "./PhotoField";
import StepRow from "./StepRow";
import { UNIT_OPTIONS } from "./units";
import {
  EMPTY_PHOTO,
  draftToInput,
  emptyIngredient,
  emptyStep,
  isUploading,
  validateDraft,
  type IngredientDraft,
  type PhotoState,
  type RecipeDraft,
  type StepDraft,
} from "./formModel";

const HERO = "hero";
const DIFFICULTIES = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
] as const;

interface RecipeFormProps {
  title: string;
  initial: RecipeDraft;
  mode: "create" | "update";
  saving: boolean;
  submitLabel: string;
  onSubmit: (input: RecipeInput) => void;
  onCancel: () => void;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="mb-4 text-2xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function getPhoto(d: RecipeDraft, target: string): PhotoState {
  return target === HERO ? d.photo : (d.steps.find((s) => s.key === target)?.photo ?? EMPTY_PHOTO);
}

function withPhoto(d: RecipeDraft, target: string, photo: PhotoState): RecipeDraft {
  if (target === HERO) return { ...d, photo };
  return { ...d, steps: d.steps.map((s) => (s.key === target ? { ...s, photo } : s)) };
}

/** Shared by the create and edit pages. */
export default function RecipeForm({
  title,
  initial,
  mode,
  saving,
  submitLabel,
  onSubmit,
  onCancel,
}: RecipeFormProps) {
  const [draft, setDraft] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const uploadTokens = useRef(new Map<string, number>());
  const { flat } = useFolders();
  const unitListId = useId();
  const cuisineListId = useId();
  const courseListId = useId();
  const uploading = isUploading(draft);

  const update = (fn: (d: RecipeDraft) => RecipeDraft) => {
    setDraft(fn);
    setDirty(true);
  };
  const set = <K extends keyof RecipeDraft>(key: K, value: RecipeDraft[K]) =>
    update((d) => ({ ...d, [key]: value }));

  // Warn before closing the tab with unsaved edits.
  useEffect(() => {
    if (!dirty || saving) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, saving]);

  const pickPhoto = async (target: string, file: File) => {
    const token = (uploadTokens.current.get(target) ?? 0) + 1;
    uploadTokens.current.set(target, token);
    const previous = getPhoto(draft, target);
    const localUrl = URL.createObjectURL(file);
    update((d) => withPhoto(d, target, { status: "uploading", localUrl }));
    try {
      const result = await uploadApiClient.uploadImage(file, target === HERO ? "recipe" : "step");
      if (uploadTokens.current.get(target) !== token) {
        URL.revokeObjectURL(result.previewUrl);
        return;
      }
      setDraft((d) =>
        withPhoto(d, target, {
          status: "ready",
          uploadKey: result.uploadKey,
          thumbUploadKey: result.thumbUploadKey,
          previewUrl: result.previewUrl,
        })
      );
    } catch (err) {
      if (uploadTokens.current.get(target) === token) {
        setDraft((d) => withPhoto(d, target, previous));
        toast.error(errorMessage(err, "Photo upload failed. Please try again."));
      }
    } finally {
      URL.revokeObjectURL(localUrl);
    }
  };

  const removePhoto = (target: string) => {
    uploadTokens.current.set(target, (uploadTokens.current.get(target) ?? 0) + 1);
    update((d) => withPhoto(d, target, EMPTY_PHOTO));
  };

  const updateIngredient = (key: string, patch: Partial<IngredientDraft>) =>
    update((d) => ({
      ...d,
      ingredients: d.ingredients.map((i) => (i.key === key ? { ...i, ...patch } : i)),
    }));

  const insertIngredientAfter = (key?: string) => {
    const row = emptyIngredient();
    setFocusKey(row.key);
    update((d) => {
      const at = key ? d.ingredients.findIndex((i) => i.key === key) + 1 : d.ingredients.length;
      const ingredients = [...d.ingredients];
      ingredients.splice(at, 0, row);
      return { ...d, ingredients };
    });
  };

  const updateStep = (key: string, patch: Partial<StepDraft>) =>
    update((d) => ({ ...d, steps: d.steps.map((s) => (s.key === key ? { ...s, ...patch } : s)) }));

  const moveStep = (index: number, delta: -1 | 1) =>
    update((d) => {
      const steps = [...d.steps];
      const [moved] = steps.splice(index, 1);
      steps.splice(index + delta, 0, moved);
      return { ...d, steps };
    });

  const addStep = () => {
    const step = emptyStep();
    setFocusKey(step.key);
    update((d) => ({ ...d, steps: [...d.steps, step] }));
  };

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const problem = validateDraft(draft);
    if (problem) {
      toast.error(problem);
      return;
    }
    setDirty(false);
    onSubmit(draftToInput(draft, mode));
  };

  const cancel = () => {
    if (dirty && !window.confirm("Discard your changes?")) return;
    onCancel();
  };

  const saveButton = (
    <Button
      variant="primary"
      onClick={() => submit()}
      loading={saving}
      disabled={uploading}
      title={uploading ? "Waiting for photos to upload" : undefined}
    >
      {submitLabel}
    </Button>
  );

  return (
    <>
      <PageHeader title={title} onBack={cancel} backLabel="Cancel" actions={saveButton} />

      <form onSubmit={submit} className="mx-auto max-w-3xl px-safe pb-10 md:px-8" noValidate>
        <datalist id={unitListId}>
          {UNIT_OPTIONS.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
        <datalist id={cuisineListId}>
          {CUISINE_OPTIONS.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <datalist id={courseListId}>
          {COURSE_OPTIONS.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>

        <div className="mt-2">
          <PhotoField
            label="Add a photo of the finished dish"
            photo={draft.photo}
            onPick={(file) => void pickPhoto(HERO, file)}
            onRemove={() => removePhoto(HERO)}
          />
        </div>

        <label className="mt-6 block">
          <span className="sr-only">Recipe title</span>
          <input
            required
            maxLength={200}
            placeholder="Recipe title"
            value={draft.title}
            onChange={(e) => set("title", e.target.value)}
            className="w-full border-b-2 border-line bg-transparent pb-2 font-display text-[clamp(1.75rem,5vw,2.5rem)] leading-tight font-bold tracking-tight outline-none placeholder:text-muted/60 focus:border-accent"
          />
        </label>
        <label className="mt-4 block">
          <span className="sr-only">Description</span>
          <textarea
            rows={2}
            maxLength={2000}
            placeholder="A short description: what it is, why you love it"
            value={draft.description}
            onChange={(e) => set("description", e.target.value)}
            className={TEXTAREA_CLASS}
          />
        </label>

        <Section title="Details">
          <div className="grid grid-cols-3 gap-3">
            <Field label="Prep (min)">
              <input
                inputMode="numeric"
                value={draft.prepTime}
                onChange={(e) => set("prepTime", e.target.value.replace(/\D/g, ""))}
                className={INPUT_CLASS}
              />
            </Field>
            <Field label="Cook (min)">
              <input
                inputMode="numeric"
                value={draft.cookTime}
                onChange={(e) => set("cookTime", e.target.value.replace(/\D/g, ""))}
                className={INPUT_CLASS}
              />
            </Field>
            <Field label="Serves">
              <input
                inputMode="decimal"
                value={draft.servings}
                onChange={(e) => set("servings", e.target.value.replace(/[^\d.]/g, ""))}
                className={INPUT_CLASS}
              />
            </Field>
          </div>
          <div className="mt-4">
            <span className="mb-1.5 block text-sm font-semibold text-muted">Difficulty</span>
            <SegmentedControl
              label="Difficulty"
              value={draft.difficulty}
              options={DIFFICULTIES}
              onChange={(v: Difficulty) => set("difficulty", v)}
            />
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Cuisine">
              <input
                list={cuisineListId}
                maxLength={100}
                value={draft.cuisine}
                onChange={(e) => set("cuisine", e.target.value)}
                className={INPUT_CLASS}
              />
            </Field>
            <Field label="Meal">
              <input
                list={courseListId}
                maxLength={100}
                value={draft.course}
                onChange={(e) => set("course", e.target.value)}
                className={INPUT_CLASS}
              />
            </Field>
          </div>
        </Section>

        <Section title="Ingredients">
          <ul className="space-y-2">
            {draft.ingredients.map((row, i) => (
              <IngredientRow
                key={row.key}
                row={row}
                index={i}
                autoFocus={row.key === focusKey}
                canRemove={draft.ingredients.length > 1}
                unitListId={unitListId}
                onChange={(patch) => updateIngredient(row.key, patch)}
                onRemove={() =>
                  update((d) => ({
                    ...d,
                    ingredients: d.ingredients.filter((x) => x.key !== row.key),
                  }))
                }
                onEnter={() => insertIngredientAfter(row.key)}
              />
            ))}
          </ul>
          <Button
            className="mt-3"
            variant="ghost"
            icon={<Plus className="size-4.5" />}
            onClick={() => insertIngredientAfter()}
          >
            Add ingredient
          </Button>
        </Section>

        <Section title="Steps">
          <ol className="space-y-3">
            {draft.steps.map((step, i) => (
              <StepRow
                key={step.key}
                step={step}
                index={i}
                count={draft.steps.length}
                autoFocus={step.key === focusKey}
                onChange={(patch) => updateStep(step.key, patch)}
                onMove={(delta) => moveStep(i, delta)}
                onRemove={() => {
                  removePhoto(step.key);
                  update((d) => ({ ...d, steps: d.steps.filter((s) => s.key !== step.key) }));
                }}
                onPickPhoto={(file) => void pickPhoto(step.key, file)}
                onRemovePhoto={() => removePhoto(step.key)}
              />
            ))}
          </ol>
          <Button
            className="mt-3"
            variant="ghost"
            icon={<Plus className="size-4.5" />}
            onClick={addStep}
          >
            Add step
          </Button>
        </Section>

        {flat.length > 0 && (
          <Section title="Folders">
            <FolderChecklist
              folders={flat}
              selected={draft.folderIds}
              onToggle={(id) => set("folderIds", toggleIn(draft.folderIds, id))}
            />
          </Section>
        )}

        <Section title="More">
          <div className="space-y-4">
            <Field label="Tags" hint="Separate with commas, e.g. vegetarian, freezer-friendly">
              <input
                value={draft.tags}
                onChange={(e) => set("tags", e.target.value)}
                className={INPUT_CLASS}
              />
            </Field>
            <Field label="Original recipe link">
              <input
                type="url"
                inputMode="url"
                autoCapitalize="off"
                placeholder="https://"
                value={draft.sourceUrl}
                onChange={(e) => set("sourceUrl", e.target.value)}
                className={INPUT_CLASS}
              />
            </Field>
            <Field label="Notes">
              <textarea
                rows={3}
                maxLength={5000}
                placeholder="Substitutions, what you'd change next time…"
                value={draft.notes}
                onChange={(e) => set("notes", e.target.value)}
                className={TEXTAREA_CLASS}
              />
            </Field>
          </div>
        </Section>

        <div className="mt-10 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button size="lg" onClick={cancel}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="lg" loading={saving} disabled={uploading}>
            {uploading ? "Uploading photos…" : submitLabel}
          </Button>
        </div>
      </form>
    </>
  );
}
