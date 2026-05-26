import { type NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const diff: string = body.input || "";
    if (!diff.trim()) return NextResponse.json({ error: "No diff provided" }, { status: 400 });

    const lines = diff.split("\n");
    const added = lines.filter(l => l.startsWith("+") && !l.startsWith("+++")).length;
    const removed = lines.filter(l => l.startsWith("-") && !l.startsWith("---")).length;
    const filesChanged = (diff.match(/^diff --git/gm) || []).length || new Set(
      lines.filter(l => l.startsWith("--- a/") || l.startsWith("+++ b/")).map(l => l.replace(/^[+-]{3}\s+[ab]\//, ""))
    ).size;

    // Detect type from diff content
    const hasNewFeature = /^\+.*(function|class|def |const \w+ = |export )/m.test(diff);
    const hasBugFix = /fix|bug|error|issue|crash|patch/i.test(diff);
    const hasRefactor = /refactor|rename|move|extract|reorganize/i.test(diff) || (added > 0 && removed > 0 && !hasNewFeature);
    const hasDocs = /\.md|readme|doc|comment/i.test(diff) || /^\+.*\/\//m.test(diff);
    const hasTest = /test|spec|jest|mocha|pytest|unittest/i.test(diff);
    const hasStyle = /\.css|style|format|lint|prettier/i.test(diff);
    const hasChore = /config|package\.json|\.env|ci|cd|docker|build/i.test(diff);
    const hasBreaking = /BREAKING|major|remove|delete|deprecat/i.test(diff);

    let type = "chore";
    if (hasBreaking) type = "BREAKING";
    else if (hasNewFeature) type = "feat";
    else if (hasBugFix) type = "fix";
    else if (hasRefactor) type = "refactor";
    else if (hasDocs) type = "docs";
    else if (hasTest) type = "test";
    else if (hasStyle) type = "style";
    else if (hasChore) type = "chore";

    // Detect scope
    const scopeMatch = diff.match(/^diff --git a\/([^/]+)/m);
    const scope = scopeMatch ? scopeMatch[1].replace(/\.\w+$/, "") : null;

    // Detect conventional commit patterns
    const hasConventional = /^(feat|fix|docs|style|refactor|test|chore|perf|ci|build|revert)(\(.+\))?!?:/m.test(diff);
    const hasEmoji = /^[🐛✨♻️📝🔧✅🎨🚀]/m.test(diff);

    return NextResponse.json({
      input: diff,
      processed: {
        linesChanged: added + removed,
        added,
        removed,
        filesChanged,
        type,
        scope,
        hasConventional,
        hasEmoji,
        hasBreaking,
        complexity: added + removed > 100 ? "large" : added + removed > 30 ? "medium" : "small",
      },
    });
  } catch {
    return NextResponse.json({ error: "Failed to process diff" }, { status: 500 });
  }
}
