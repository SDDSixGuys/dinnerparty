import { useState } from "react";
import Button from "./Button";
import { INPUT_CLASS } from "../lib/inputStyles";

interface DevLoginFormProps {
  onSubmit: (email: string) => Promise<void>;
}

/** Only rendered when the server advertises the "dev" provider (local development). */
export default function DevLoginForm({ onSubmit }: DevLoginFormProps) {
  const [email, setEmail] = useState("dev@example.com");
  const [pending, setPending] = useState(false);

  return (
    <form
      className="mt-6 rounded-2xl border border-dashed border-line p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setPending(true);
        try {
          await onSubmit(email.trim());
        } finally {
          setPending(false);
        }
      }}
    >
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold text-muted">
          Dev login (local only)
        </span>
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={INPUT_CLASS}
        />
      </label>
      <Button type="submit" className="mt-3 w-full" loading={pending}>
        Sign in as this user
      </Button>
    </form>
  );
}
