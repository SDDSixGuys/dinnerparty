import { LogOut, MonitorSmartphone, Trash2 } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { authApiClient } from "../api/auth";
import { useAuth } from "../auth/AuthContext";
import Avatar from "../components/Avatar";
import Button from "../components/Button";
import ConfirmDialog from "../components/ConfirmDialog";
import PageHeader from "../components/PageHeader";
import { errorMessage } from "../lib/errors";
import { INPUT_CLASS } from "../lib/inputStyles";

export default function ProfilePage() {
  const { user, setUser, signOut, endSession } = useAuth();
  const [name, setName] = useState(user?.displayName ?? "");
  const [savingName, setSavingName] = useState(false);
  const [everywhereOpen, setEverywhereOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pending, setPending] = useState(false);

  if (!user) return null;
  const trimmed = name.trim();

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingName(true);
    try {
      const { user: updated } = await authApiClient.updateProfile({ displayName: trimmed });
      setUser(updated);
      setName(updated.displayName);
      toast.success("Name saved");
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't save your name"));
    } finally {
      setSavingName(false);
    }
  };

  const signOutEverywhere = async () => {
    setPending(true);
    try {
      await authApiClient.signOutEverywhere();
      toast.success("Signed out on all devices");
      endSession();
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't sign out other devices"));
      setPending(false);
    }
  };

  const deleteAccount = async () => {
    setPending(true);
    try {
      await authApiClient.deleteAccount();
      toast.success("Your account and recipes have been deleted");
      endSession();
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't delete your account"));
      setPending(false);
    }
  };

  return (
    <>
      <PageHeader title="Profile" />
      <div className="mx-auto max-w-2xl px-safe md:px-8">
        <div className="flex items-center gap-4">
          <Avatar name={user.displayName} url={user.avatarUrl} className="size-16 text-2xl" />
          <div className="min-w-0">
            <p className="truncate font-display text-2xl font-bold">{user.displayName}</p>
            <p className="truncate text-muted">{user.email}</p>
          </div>
        </div>

        <form onSubmit={saveName} className="mt-8">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-muted">Display name</span>
            <div className="flex gap-2">
              <input
                value={name}
                maxLength={50}
                autoComplete="name"
                onChange={(e) => setName(e.target.value)}
                className={INPUT_CLASS}
              />
              <Button
                type="submit"
                variant="primary"
                className="min-h-12"
                loading={savingName}
                disabled={!trimmed || trimmed === user.displayName}
              >
                Save
              </Button>
            </div>
          </label>
          <p className="mt-2 text-sm text-muted">
            Your email comes from your sign-in provider and can't be changed here.
          </p>
        </form>

        <section className="mt-10" aria-labelledby="sessions-heading">
          <h2 id="sessions-heading" className="text-2xl font-semibold">
            Sessions
          </h2>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <Button icon={<LogOut className="size-4.5" />} onClick={() => void signOut()}>
              Sign out
            </Button>
            <Button
              icon={<MonitorSmartphone className="size-4.5" />}
              onClick={() => setEverywhereOpen(true)}
            >
              Sign out of all devices
            </Button>
          </div>
        </section>

        <section
          className="mt-10 rounded-2xl border border-danger/40 p-5"
          aria-labelledby="delete-heading"
        >
          <h2 id="delete-heading" className="text-xl font-semibold">
            Delete account
          </h2>
          <p className="mt-1 text-muted">
            Permanently deletes your account, recipes, folders and photos. This can't be undone.
          </p>
          <Button
            variant="danger"
            className="mt-4"
            icon={<Trash2 className="size-4.5" />}
            onClick={() => setDeleteOpen(true)}
          >
            Delete account
          </Button>
        </section>
      </div>

      <ConfirmDialog
        open={everywhereOpen}
        onClose={() => setEverywhereOpen(false)}
        onConfirm={signOutEverywhere}
        pending={pending}
        title="Sign out of all devices?"
        description="You'll be signed out everywhere, including this device, and need to sign in again."
        confirmLabel="Sign out everywhere"
      />
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={deleteAccount}
        pending={pending}
        title="Delete your account?"
        description="All your recipes, folders and photos will be permanently deleted."
        confirmLabel="Delete my account"
        confirmText="delete"
      />
    </>
  );
}
