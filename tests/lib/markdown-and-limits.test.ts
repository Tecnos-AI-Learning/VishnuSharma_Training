import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Markdown, parseMarkdown } from "@/components/markdown";
import { SignInLimiter } from "@/lib/rate-limit";
import { initials } from "@/components/profile-menu";
import { articles } from "../../prisma/seed-data/articles";

const html = (source: string) => renderToStaticMarkup(createElement(Markdown, { source }));

describe("Markdown", () => {
  it("renders headings, lists, paragraphs, bold and italic", () => {
    const out = html("Intro with **bold** and *italic*.\n\n## Steps\n1. First\n2. Second\n\n## Bring\n- Card\n- Passport");
    expect(out).toContain("<p>Intro with <strong>bold</strong> and <em>italic</em>.</p>");
    expect(out).toMatch(/<h2[^>]*>Steps<\/h2>/);
    expect(out).toMatch(/<ol[^>]*><li>First<\/li><li>Second<\/li><\/ol>/);
    expect(out).toMatch(/<ul[^>]*><li>Card<\/li><li>Passport<\/li><\/ul>/);
  });

  it("never passes HTML through", () => {
    const out = html('<script>alert(1)</script> <img src=x onerror="alert(1)"> **<b>x</b>**');
    expect(out).not.toContain("<script>");
    expect(out).not.toContain("<img");
    expect(out).toContain("&lt;script&gt;");
  });

  it("joins wrapped lines into one paragraph and leaves stray asterisks alone", () => {
    expect(parseMarkdown("one\ntwo\n\nthree")).toEqual([
      { kind: "p", text: "one two" },
      { kind: "p", text: "three" },
    ]);
    expect(html("2 * 3 = 6")).toContain("2 * 3 = 6");
  });

  it("starts a new list when the list type changes", () => {
    expect(parseMarkdown("- a\n1. b").map((b) => b.kind)).toEqual(["ul", "ol"]);
  });

  it("renders every starter guide with its required sections", () => {
    for (const a of articles) {
      for (const body of [a.bodyEn, a.bodyJa]) {
        const out = html(body);
        expect(parseMarkdown(body).length, a.slug).toBeGreaterThan(0);
        // No Markdown syntax left over as visible text.
        expect(out, a.slug).not.toContain("**");
        expect(out, a.slug).not.toMatch(/<p>(- |\d+\. |## )/);
      }
      if (a.category === "ADMIN_PROCEDURE") {
        expect(parseMarkdown(a.bodyEn).filter((b) => b.kind === "h2").map((b) => (b as { text: string }).text)).toEqual(
          expect.arrayContaining(["Steps", "What to bring"]),
        );
      }
    }
  });
});

describe("profile menu initials", () => {
  it("uses the first and last name's first letters", () => {
    expect(initials("Ana Souza")).toBe("AS");
    expect(initials("  maria  de la  cruz ")).toBe("MC");
    expect(initials("Minh")).toBe("M");
    expect(initials("鈴木 花子")).toBe("鈴花");
    expect(initials("")).toBe("?");
  });
});

describe("sign-in rate limit", () => {
  it("locks an email after 5 failures for 15 minutes", () => {
    const limiter = new SignInLimiter(5, 15 * 60_000);
    const t0 = 1_000_000;
    for (let i = 0; i < 4; i++) limiter.recordFailure("A@example.com", t0);
    expect(limiter.retryAfter("a@example.com", t0)).toBe(0);
    limiter.recordFailure("a@example.com", t0);
    expect(limiter.retryAfter("a@example.com", t0 + 60_000)).toBe(14 * 60_000);
    expect(limiter.retryAfter("other@example.com", t0)).toBe(0);
    expect(limiter.retryAfter("a@example.com", t0 + 15 * 60_000)).toBe(0);
  });

  it("forgets failures after a successful sign-in", () => {
    const limiter = new SignInLimiter(2, 60_000);
    limiter.recordFailure("b@example.com", 0);
    limiter.recordSuccess("b@example.com");
    limiter.recordFailure("b@example.com", 0);
    expect(limiter.retryAfter("b@example.com", 0)).toBe(0);
  });
});
