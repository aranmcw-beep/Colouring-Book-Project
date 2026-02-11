import GenerateForm from "@/components/GenerateForm";

export default function Home() {
  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <main className="mx-auto max-w-2xl px-6 py-12">
        <h1 className="text-3xl font-semibold tracking-tight">
          Custom Colouring Book (MVP)
        </h1>
        <p className="mt-3 text-sm text-zinc-600">
          Upload a photo, add a note, and this will generate a multi‑page PDF of
          black‑and‑white colouring pages.
        </p>

        <div className="mt-8 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <GenerateForm />
        </div>

        <div className="mt-8 text-xs text-zinc-500">
          <p>
            MVP note: generating 20 pages can exceed serverless limits on Vercel.
            Start with 5 pages; you can raise it later.
          </p>
        </div>
      </main>
    </div>
  );
}
