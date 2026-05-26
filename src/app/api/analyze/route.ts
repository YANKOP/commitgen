import { type NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const diff: string = body.input || "";
    const analysis: string = body.analysis || "";

    if (!diff.trim()) return NextResponse.json({ error: "No diff provided" }, { status: 400 });

    const apiKey = process.env.MIMO_API_KEY;
    if (!apiKey) return NextResponse.json({ error: "MIMO_API_KEY not configured" }, { status: 500 });

    const systemPrompt = `You are CommitGen, an expert at writing conventional commit messages. Given a git diff, generate the perfect commit message.

Analysis context: ${analysis}

Respond with these exact sections:

## 📝 Generated Commit Message
A single-line conventional commit message (type(scope): description). Max 72 chars. No period at end.

## 📋 Extended Message
A multi-line version with:
- Subject line (same as above)
- Blank line
- Body paragraph explaining WHAT changed and WHY (not how)
- Blank line
- Footer with any breaking change notes

## 🔍 Diff Summary
Brief summary of what the diff does in plain English.

## 💡 Suggestions
1-2 tips for improving this commit (e.g., splitting into smaller commits).`;

    const response = await fetch("https://token-plan-sgp.xiaomimimo.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "mimo-v2.5-pro",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Generate a commit message for this diff:\n\n${diff.slice(0, 4000)}` },
        ],
        max_tokens: 2000,
        temperature: 0.2,
        stream: true,
      }),
    });

    if (!response.ok) return NextResponse.json({ error: `MiMo API error: ${response.status}` }, { status: 502 });

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const reader = response.body?.getReader();
        if (!reader) { controller.close(); return; }
        const decoder = new TextDecoder();
        let buffer = "";
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed || !trimmed.startsWith("data: ")) continue;
              const data = trimmed.slice(6);
              if (data === "[DONE]") continue;
              try {
                const parsed = JSON.parse(data);
                const content = parsed.choices?.[0]?.delta?.content;
                if (content) controller.enqueue(encoder.encode(content));
              } catch { /* skip */ }
            }
          }
        } catch (err) { console.error("Stream error:", err); }
        finally { controller.close(); }
      },
    });

    return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache" } });
  } catch {
    return NextResponse.json({ error: "Analysis failed" }, { status: 500 });
  }
}
