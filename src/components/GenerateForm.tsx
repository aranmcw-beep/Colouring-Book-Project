"use client";

import { useState } from "react";

export default function GenerateForm() {
  const [file, setFile] = useState<File | null>(null);
  const [instructions, setInstructions] = useState<string>(
    "Include a dog in every scene."
  );
  const [pages, setPages] = useState<number>(5);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!file) {
      setError("Please choose a photo.");
      return;
    }

    setBusy(true);
    try {
      const form = new FormData();
      form.append("photo", file);
      form.append("custom_instructions", instructions);
      form.append("pages", String(pages));

      const res = await fetch("/api/generate", {
        method: "POST",
        body: form,
      });

      if (!res.ok) {
        const txt = await res.text();
        throw new Error(txt || `Request failed (${res.status})`);
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = url;
      a.download = "colouring-book.pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err?.message ?? "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div>
        <label className="block text-sm font-medium">Photo</label>
        <input
          type="file"
          accept="image/*"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="mt-2 block w-full text-sm"
        />
      </div>

      <div>
        <label className="block text-sm font-medium">Instructions</label>
        <textarea
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          className="mt-2 w-full rounded-lg border border-zinc-300 p-3 text-sm"
          rows={4}
          placeholder='e.g. "Include a dog in every scene"'
        />
      </div>

      <div>
        <label className="block text-sm font-medium">Pages (MVP)</label>
        <input
          type="number"
          min={1}
          max={20}
          value={pages}
          onChange={(e) => setPages(Number(e.target.value))}
          className="mt-2 w-32 rounded-lg border border-zinc-300 p-2 text-sm"
        />
        <p className="mt-1 text-xs text-zinc-500">Try 5 first on Vercel.</p>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={busy}
        className="inline-flex items-center justify-center rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
      >
        {busy ? "Generating… (can take a minute)" : "Generate PDF"}
      </button>
    </form>
  );
}
