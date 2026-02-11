import { NextResponse } from "next/server";
import OpenAI from "openai";
import { PDFDocument } from "pdf-lib";

export const runtime = "nodejs"; // pdf-lib + buffers

function mustGetEnv(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var: ${name}`);
  return v;
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

async function fileToBase64(file: File) {
  const ab = await file.arrayBuffer();
  return Buffer.from(ab).toString("base64");
}

async function describePhoto(openai: OpenAI, photoBase64: string) {
  // Use a vision-capable model to extract a neutral description.
  const resp = await openai.responses.create({
    model: "gpt-4.1-mini",
    input: [
      {
        role: "user",
        content: [
          {
            type: "input_text",
            text: "Describe the main subject(s) in this photo in a neutral way for downstream illustration prompts. Avoid guessing identities. Keep it to 2-4 sentences.",
          },
          {
            type: "input_image",
            image_url: `data:image/jpeg;base64,${photoBase64}`,
            detail: "auto",
          },
        ],
      },
    ],
  });

  const text = resp.output_text?.trim();
  return text || "A person";
}

async function generateScenarios(openai: OpenAI, subjectDesc: string, customInstructions: string, pages: number) {
  const schemaHint = {
    scenarios: Array.from({ length: pages }).map((_, i) => ({
      index: i + 1,
      text: "",
    })),
  };

  const resp = await openai.responses.create({
    model: "gpt-4.1-mini",
    input: [
      {
        role: "user",
        content: [
          {
            type: "input_text",
            text:
              `Create ${pages} short scene descriptions for a personalised colouring book.\n\n` +
              `Subject (from customer photo): ${subjectDesc}\n` +
              `Customer instructions: ${customInstructions}\n\n` +
              `Rules:\n` +
              `- One scene per page, suitable for a single colouring page.\n` +
              `- Keep each scene to 1 sentence.\n` +
              `- Make them varied (different locations/activities).\n` +
              `- Keep family-friendly.\n\n` +
              `Return STRICT JSON ONLY, in the format: ${JSON.stringify(schemaHint)}`,
          },
        ],
      },
    ],
  });

  const raw = resp.output_text?.trim() || "";
  let parsed: any;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // fallback: attempt to extract json block
    const m = raw.match(/\{[\s\S]*\}/);
    if (!m) throw new Error("AI did not return JSON");
    parsed = JSON.parse(m[0]);
  }

  const scenarios: Array<{ index: number; text: string }> = parsed?.scenarios;
  if (!Array.isArray(scenarios) || scenarios.length !== pages) {
    throw new Error("Invalid scenario JSON from AI");
  }
  return scenarios;
}

async function generateLineArtPng(openai: OpenAI, scenarioText: string) {
  // Generate a single black-and-white line art image.
  const prompt =
    `Black and white line art for a children's colouring book. ` +
    `Clean bold outlines, no shading, no grey, no colour, white background. ` +
    `Scene: ${scenarioText}`;

  const img = await openai.images.generate({
    model: "gpt-image-1",
    prompt,
    size: "1024x1024",
    // quality: "high" // (optional; depends on account)
  });

  const b64 = img.data?.[0]?.b64_json;
  if (!b64) throw new Error("Image API did not return base64");
  return Buffer.from(b64, "base64");
}

export async function POST(req: Request) {
  try {
    const apiKey = mustGetEnv("OPENAI_API_KEY");
    const openai = new OpenAI({ apiKey });

    const form = await req.formData();
    const photo = form.get("photo");
    const customInstructions = String(form.get("custom_instructions") || "").trim();
    const pagesRaw = Number(form.get("pages") || process.env.COLORING_BOOK_PAGES || 5);
    const pages = clamp(Number.isFinite(pagesRaw) ? pagesRaw : 5, 1, 20);

    if (!(photo instanceof File)) {
      return new NextResponse("Missing photo file", { status: 400 });
    }

    const photoB64 = await fileToBase64(photo);
    const subjectDesc = await describePhoto(openai, photoB64);
    const scenarios = await generateScenarios(openai, subjectDesc, customInstructions, pages);

    // Build PDF
    const pdf = await PDFDocument.create();

    for (const s of scenarios) {
      const png = await generateLineArtPng(openai, s.text);
      const image = await pdf.embedPng(png);

      // A4 page at 72dpi: 595 x 842 points.
      const page = pdf.addPage([595, 842]);
      const margin = 36;
      const maxW = 595 - margin * 2;
      const maxH = 842 - margin * 2;

      const scale = Math.min(maxW / image.width, maxH / image.height);
      const w = image.width * scale;
      const h = image.height * scale;

      page.drawImage(image, {
        x: (595 - w) / 2,
        y: (842 - h) / 2,
        width: w,
        height: h,
      });
    }

    const pdfBytes = await pdf.save();

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="colouring-book.pdf"',
        "Cache-Control": "no-store",
      },
    });
  } catch (err: any) {
    console.error(err);
    return new NextResponse(err?.message ?? "Server error", { status: 500 });
  }
}
