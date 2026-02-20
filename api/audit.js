export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "ANTHROPIC_API_KEY not configured. Add it in Vercel → Settings → Environment Variables." });
  }

  try {
    const { url, copyType, awareness, funnel } = req.body;

    if (!url) {
      return res.status(400).json({ error: "URL is required" });
    }

    // ─── Step 1: Fetch the website HTML directly from the server ───
    let pageText = "";
    try {
      const siteRes = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(15000),
      });

      if (!siteRes.ok) {
        return res.status(400).json({ error: "Could not access " + url + " — received HTTP " + siteRes.status + ". Make sure the URL is correct and publicly accessible." });
      }

      const html = await siteRes.text();

      pageText = html
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/<style[\s\S]*?<\/style>/gi, "")
        .replace(/<noscript[\s\S]*?<\/noscript>/gi, "")
        .replace(/<svg[\s\S]*?<\/svg>/gi, "")
        .replace(/<\/?(h[1-6]|p|div|section|article|header|footer|li|tr|br|hr)[^>]*>/gi, "\n")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&rsquo;/g, "'")
        .replace(/&lsquo;/g, "'")
        .replace(/&rdquo;/g, "\u201D")
        .replace(/&ldquo;/g, "\u201C")
        .replace(/&mdash;/g, "\u2014")
        .replace(/&ndash;/g, "\u2013")
        .replace(/&#x27;/g, "'")
        .replace(/&#\d+;/g, " ")
        .replace(/[ \t]+/g, " ")
        .replace(/\n\s*\n/g, "\n\n")
        .trim();

      if (pageText.length > 12000) {
        pageText = pageText.substring(0, 12000) + "\n\n[Truncated at 12,000 characters]";
      }

      if (pageText.length < 50) {
        return res.status(400).json({ error: "Could not extract meaningful text. The site may rely on JavaScript rendering (SPAs like React/Next.js render client-side). Try pasting the copy manually in Paste mode instead." });
      }

    } catch (fetchErr) {
      if (fetchErr.name === "TimeoutError" || fetchErr.name === "AbortError") {
        return res.status(400).json({ error: "Timed out trying to reach " + url + ". The site may be slow or blocking automated requests." });
      }
      return res.status(400).json({ error: "Could not fetch " + url + ": " + fetchErr.message });
    }

    // ─── Step 2: Send extracted text to Claude for SOP analysis ───
    const systemPrompt = 'You are LK Digital\'s senior copy auditor. Analyze website copy against the 12-Principle SOP:\n\nP1: One Reader, One Message, One CTA\nP2: Headline carries 80% of weight\nP3: Lead with transformation, not product\nP4: Specificity is credibility\nP5: Write conversationally (grade 6-8)\nP6: Use frameworks (PAS, AIDA, 4Ps, BAB, QUEST, SLAP)\nP7: Social proof is the multiplier\nP8: Objection handling\nP9: Open loops and curiosity gaps\nP10: Formatting is a conversion tool\nP11: CTA must be unmistakable and benefit-oriented\nP12: Test everything\n\nBanned words: very, really, truly, revolutionary, game-changing, world-class, best-in-class, solutions, leverage, synergy, utilize, in order to, click here, at the end of the day, innovative, robust, seamless, holistic, paradigm, amazing, incredible, cutting-edge, state-of-the-art, disruptive.\n\nRespond ONLY in valid JSON with this structure:\n{"pages":[{"page":"Page name","extracted_copy":"Key copy found (max 500 chars)","overall_score":72,"principle_scores":[{"id":1,"name":"One Reader, One Message, One CTA","score":75,"finding":"What you found","fix":"Rewrite suggestion"},{"id":2,"name":"Headline / Hook Strength","score":60,"finding":"...","fix":"..."},{"id":3,"name":"Reader-Centric (You vs We)","score":55,"finding":"...","fix":"..."},{"id":4,"name":"Specificity & Credibility","score":50,"finding":"...","fix":"..."},{"id":5,"name":"Conversational Clarity","score":70,"finding":"...","fix":"..."},{"id":6,"name":"Framework Application","score":60,"finding":"...","fix":"..."},{"id":7,"name":"Social Proof Presence","score":40,"finding":"...","fix":"..."},{"id":8,"name":"Objection Handling","score":45,"finding":"...","fix":"..."},{"id":9,"name":"Curiosity & Open Loops","score":50,"finding":"...","fix":"..."},{"id":10,"name":"Formatting & Scannability","score":65,"finding":"...","fix":"..."},{"id":11,"name":"CTA Strength","score":55,"finding":"...","fix":"..."},{"id":12,"name":"Test Readiness","score":null,"finding":"Advisory","fix":"Suggestion"}],"banned_words_found":["word1"],"top_3_fixes":[{"priority":1,"current":"Exact current copy","suggested":"Rewritten version","reason":"Why better per SOP"}]}],"site_summary":{"overall_score":68,"biggest_wins":["Win 1"],"critical_fixes":["Fix 1"],"tone_assessment":"Tone analysis"}}';

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 4096,
        system: systemPrompt,
        messages: [{
          role: "user",
          content: "Here is extracted text from " + url + ". Audit ALL copy against the 12 SOP principles.\n\nContext:\n- Copy type: " + (copyType || "Landing Page") + "\n- Awareness level: " + (awareness || "Problem-Aware") + "\n- Funnel stage: " + (funnel || "TOFU") + "\n\n--- PAGE CONTENT ---\n" + pageText + "\n--- END ---\n\nScore all 12 principles. Flag banned words. Write 3 specific rewrites with exact current vs improved copy. Respond ONLY in JSON."
        }],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({ error: "Anthropic API error: " + response.status, details: errText });
    }

    const data = await response.json();
    const textBlocks = data.content?.filter(b => b.type === "text").map(b => b.text).join("\n") || "";

    if (!textBlocks.trim()) {
      return res.status(500).json({ error: "No analysis returned from AI." });
    }

    const cleaned = textBlocks.replace(/```json\s*|```\s*/g, "").trim();
    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch (e) {
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsed = JSON.parse(jsonMatch[0]);
      } else {
        return res.status(500).json({ error: "Could not parse AI response.", raw: textBlocks.substring(0, 500) });
      }
    }

    return res.status(200).json(parsed);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
