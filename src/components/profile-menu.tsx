"use client";
// Profile button for the top-right of the header: shows initials and name; opens a panel with the
// user's name, email, role and a Sign out button. Built on <details> so it also works before the
// page's JavaScript loads; the script only adds closing on outside click and Escape.
import { useEffect, useRef } from "react";

export interface ProfileMenuProps {
  name: string;
  email: string;
  roleLabel: string;
  signOutLabel: string;
  menuLabel: string;
  signOut: () => Promise<void>;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = [...parts[0]][0] ?? "";
  const last = parts.length > 1 ? ([...parts[parts.length - 1]][0] ?? "") : "";
  return (first + last).toUpperCase();
}

export function ProfileMenu({ name, email, roleLabel, signOutLabel, menuLabel, signOut }: ProfileMenuProps) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const close = () => {
      if (ref.current?.open) ref.current.open = false;
    };
    const onPointer = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && ref.current?.open) {
        close();
        ref.current.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <details ref={ref} className="group relative" data-testid="profile-menu">
      <summary
        aria-label={`${menuLabel}: ${name}`}
        className="flex cursor-pointer list-none items-center gap-2 rounded-full border border-zinc-200 bg-white py-1 pl-1 pr-3 text-sm hover:bg-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 [&::-webkit-details-marker]:hidden"
      >
        <span
          aria-hidden="true"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-sky-700 text-xs font-semibold text-white"
        >
          {initials(name)}
        </span>
        <span className="hidden max-w-40 truncate text-zinc-700 sm:inline">{name}</span>
        <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 text-zinc-500 transition-transform group-open:rotate-180">
          <path fill="currentColor" d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z" />
        </svg>
      </summary>
      <div className="absolute right-0 z-20 mt-2 w-72 rounded-lg border border-zinc-200 bg-white p-4 shadow-lg">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-700 text-sm font-semibold text-white"
          >
            {initials(name)}
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium text-zinc-900">{name}</p>
            <p className="truncate text-sm text-zinc-600" data-testid="profile-email">
              {email}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">{roleLabel}</p>
          </div>
        </div>
        <form action={signOut} className="mt-4 border-t border-zinc-100 pt-3">
          <button
            type="submit"
            className="w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
          >
            {signOutLabel}
          </button>
        </form>
      </div>
    </details>
  );
}
