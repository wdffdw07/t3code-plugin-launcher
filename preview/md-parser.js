(() => {
  "use strict";

  const mdExtension = /\.(md|markdown|mdx|mdown|mkd|mkdn)$/i;
  const allowedTags = new Set("a br details div hr img kbd mark p picture source span sub summary sup table tbody td th thead tr".split(" "));
  const blockedTags = new Set("script iframe object embed form style template svg math".split(" "));
  const voidTags = new Set(["br", "hr", "img", "source"]);
  const alerts = new Set(["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"]);
  const htmlEntities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", colon: ":", tab: "\t", newline: "\n", nbsp: "\u00a0" };

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[char]);
  }

  function decodeEntities(value) {
    return value.replace(/&#(x[\da-f]{1,8}|\d{1,10});?|&([a-z]+);/gi, (match, numeric, named) => {
      if (!numeric) return htmlEntities[named.toLowerCase()] ?? match;
      const point = numeric[0].toLowerCase() === "x" ? Number.parseInt(numeric.slice(1), 16) : Number(numeric);
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "\uFFFD";
    });
  }

  function safeUrl(raw, image = false) {
    const value = decodeEntities(raw).trim();
    if (!value || /[\x00-\x1f\x7f]/.test(value)) return "";
    if (/^(?:https?:\/\/|\/\/)/i.test(value)) return value;
    if (!image && /^mailto:/i.test(value)) return value;
    if (image && /^data:image\/(?:png|jpe?g|gif|webp|avif|bmp);base64,[a-z\d+/=]+$/i.test(value)) return value;
    if (/^[^/?#\\]*:|^[\\]{2}/.test(value)) return "";
    return value;
  }

  function relative(url) {
    return !/^(?:[\/\\#]|[\w+.-]+:)/.test(url);
  }

  function plainText(html) {
    return decodeEntities(html.replace(/<[^>]*>/g, "")).trim();
  }

  function takeFrontmatter(lines) {
    if (lines[0]?.trim() !== "---") return [];
    const end = lines.findIndex((line, index) => index > 0 && /^(?:---|\.\.\.)\s*$/.test(line));
    if (end < 0) return [];
    const entries = [];
    let continuation = null;
    for (const line of lines.slice(1, end)) {
      if (/^\s*(?:#.*)?$/.test(line)) continue;
      const match = /^([\w.-]+|["'][^"']+["']):(?:\s+|$)(.*)$/.exec(line);
      if (match) {
        const key = match[1].replace(/^["']|["']$/g, "");
        const raw = match[2].trim();
        const value = raw.replace(/^(?:"([^"]*)"|'([^']*)')$/, (_, double, single) => double ?? single);
        continuation = { entry: [key, /^[|>][-+]?$/g.test(value) ? "" : value], separator: value.startsWith("|") ? "\n" : " " };
        entries.push(continuation.entry);
      } else if (continuation && /^\s+/.test(line)) {
        continuation.entry[1] += (continuation.entry[1] ? continuation.separator : "") + line.trim().replace(/^-\s+/, "");
      } else return [];
    }
    lines.splice(0, end + 1);
    return entries;
  }

  function tableCells(line) {
    const cells = [];
    let current = "";
    let ticks = 0;
    let delimiters = 0;
    line = line.trim();
    for (let index = 0; index < line.length; index += 1) {
      const char = line[index];
      if (char === "\\" && line[index + 1] === "|") {
        current += ticks ? "|" : "\\|";
        index += 1;
      } else if (char === "`") {
        let end = index + 1;
        while (line[end] === "`") end += 1;
        const count = end - index;
        if (ticks === count) ticks = 0;
        else if (!ticks && codeEnd(line, end, count) >= 0) ticks = count;
        current += line.slice(index, end);
        index = end - 1;
      } else if (!ticks && char === "|") {
        delimiters += 1;
        if (index || current) cells.push(current.trim());
        current = "";
      } else current += char;
    }
    if (!line.endsWith("|") || current) cells.push(current.trim());
    return delimiters ? cells : null;
  }

  function codeEnd(value, from, count) {
    let index = from;
    while ((index = value.indexOf("`", index)) >= 0) {
      let end = index + 1;
      while (value[end] === "`") end += 1;
      if (end - index === count) return index;
      index = end;
    }
    return -1;
  }

  function destination(value, from) {
    if (value[from] !== "(") return null;
    let index = from + 1;
    while (value[index] === " " || value[index] === "\t") index += 1;
    const start = index;
    let depth = 0;
    let raw;
    if (value[index] === "<") {
      const end = value.indexOf(">", index + 1);
      if (end < 0 || /[<\n]/.test(value.slice(index + 1, end))) return null;
      raw = value.slice(index + 1, end);
      index = end + 1;
    } else {
      while (index < value.length && !/\s/.test(value[index])) {
        const char = value[index];
        if (char === "\\" && /[()]/.test(value[index + 1] || "")) index += 1;
        else if (char === "(") depth += 1;
        else if (char === ")") {
          if (!depth) break;
          depth -= 1;
        }
        index += 1;
      }
      if (depth) return null;
      raw = value.slice(start, index);
    }
    const end = /^[ \t]*(?:(?:"([^"\n]*)"|'([^'\n]*)')[ \t]*)?\)/.exec(value.slice(index));
    return end ? { raw: raw.replace(/\\([()])/g, "$1"), title: end[1] ?? end[2], end: index + end[0].length } : null;
  }

  function parseMarkdown(source, options = {}) {
    const raw = String(source ?? "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/\0/g, "\uFFFD");
    const lines = raw.split("\n");
    const frontmatter = takeFrontmatter(lines);
    const toc = [];
    const ids = new Set();
    const definitions = new Map();
    const footnotes = new Map();
    let hasMath = false, hasMermaid = false, hasCode = false;

    const math = (value, display) => {
      hasMath = true;
      const className = display ? "t3md-math-display" : "t3md-math-inline";
      return '<span class="' + className + '" data-source="' + escapeHtml(value) + '">' + escapeHtml(value) + "</span>";
    };

    function assetUrl(value) {
      const safe = safeUrl(value, true);
      return safe && relative(safe) && options.resolveAssetUrl ? safeUrl(options.resolveAssetUrl(safe) || "", true) : safe;
    }

    function hrefAttributes(value) {
      const url = safeUrl(value);
      if (!url) return "";
      const isMd = relative(url) && mdExtension.test(url.split(/[?#]/)[0]);
      const resolved = isMd && options.resolveMdLink ? options.resolveMdLink(url) : null;
      return ' href="' + escapeHtml(safeUrl(typeof resolved === "string" ? resolved : resolved?.href || url) || "#") + '"' +
        (isMd ? ' data-t3md-link="' + escapeHtml(resolved?.path || url) + '"' : "");
    }

    function rawTag(value, start) {
      if (value.startsWith("<!--", start)) {
        const end = value.indexOf("-->", start + 4);
        return { html: "", end: end >= 0 ? end + 3 : value.length };
      }
      const match = /^<(\/?)([a-z][a-z\d-]*)(?=[\s/>])((?:[^<>"']|"[^"]*"|'[^']*')*)>/i.exec(value.slice(start));
      if (!match) return null;
      const [, close, name, tail] = match;
      const tag = name.toLowerCase();
      let end = start + match[0].length;
      if (blockedTags.has(tag) && !close && tag !== "embed") {
        const closing = new RegExp("</" + tag + "\\s*>", "ig");
        closing.lastIndex = end;
        const found = closing.exec(value);
        end = found ? closing.lastIndex : end;
      }
      if (!allowedTags.has(tag)) return { html: "", end };
      if (close) return { html: voidTags.has(tag) ? "" : "</" + tag + ">", end };

      const attrs = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      const seen = new Set();
      let html = "<" + tag;
      for (const attribute of tail.matchAll(attrs)) {
        const key = attribute[1].toLowerCase();
        const rawAttribute = attribute[2] ?? attribute[3] ?? attribute[4];
        if (seen.has(key)) continue;
        seen.add(key);
        if (tag === "details" && key === "open") html += " open";
        if (rawAttribute === undefined) continue;
        let safe = "";
        if (key === "href" && tag === "a") html += hrefAttributes(rawAttribute);
        else if (key === "src" && tag === "img") safe = assetUrl(rawAttribute);
        else if (key === "srcset" && (tag === "img" || tag === "source")) {
          safe = rawAttribute.split(",").map((part) => {
            const [url, descriptor = ""] = part.trim().split(/\s+/);
            const src = assetUrl(url);
            return src && (!descriptor || /^(?:\d+w|\d+(?:\.\d+)?x)$/.test(descriptor)) ? [src, descriptor].filter(Boolean).join(" ") : "";
          }).filter(Boolean).join(", ");
        } else if (key === "title" || (key === "alt" && tag === "img") || (tag === "source" && key === "media")) {
          safe = decodeEntities(rawAttribute);
        } else if ((tag === "img" && (key === "width" || key === "height") ||
            (tag === "th" || tag === "td") && (key === "colspan" || key === "rowspan")) && /^\d{1,4}$/.test(rawAttribute)) {
          safe = rawAttribute;
        }
        if (safe) html += " " + key + '="' + escapeHtml(safe) + '"';
      }
      if (tag === "img") html += ' loading="lazy"';
      return { html: html + ">", end };
    }

    function inline(value, depth = 0) {
      if (depth > 16) return escapeHtml(value);
      const tokens = [];
      const protect = (html) => "\0" + (tokens.push(html) - 1) + "\0";
      const pattern = /`+|\\[\\`*_[\]{}()#!.+\->~|$]|\${1,2}|!?\[|<|&(?:#(?:x[\da-f]+|\d+);?|[a-z]+;)|https?:\/\/[^\s<>]+|\n/gi;
      let text = "", offset = 0;
      for (let match; (match = pattern.exec(value));) {
        const start = match.index;
        const part = match[0];
        let end = pattern.lastIndex;
        let html;
        if (part[0] === "`") {
          const close = codeEnd(value, end, part.length);
          if (close >= 0) {
            let code = value.slice(end, close).replace(/\n/g, " ");
            if (/^ .* $/.test(code) && /[^ ]/.test(code)) code = code.slice(1, -1);
            html = "<code>" + escapeHtml(code) + "</code>";
            end = close + part.length;
          }
        } else if (part === "\\(" || part === "\\[" || part === "$" || part === "$$") {
          let close = -1;
          if (part === "$") {
            const line = value.slice(end).split("\n", 1)[0];
            const tex = /^(?![\s$])((?:\\.|[^$\\])*?[^\s$])\$(?![\d$])/.exec(line);
            if (tex && !/(^|[^\\])\\$/.test(tex[1])) close = end + tex[1].length;
          } else {
            const delimiter = part === "\\(" ? "\\)" : part === "\\[" ? "\\]" : "$$";
            close = value.indexOf(delimiter, end);
          }
          if (close > end) {
            html = math(value.slice(end, close), part === "$$" || part === "\\[");
            end = close + (part === "$" ? 1 : 2);
          } else if (part.startsWith("\\")) html = escapeHtml(part[1]);
        } else if (part.startsWith("\\")) html = escapeHtml(part.slice(1));
        else if (part === "[" || part === "![") {
          const label = /^(?:\\.|[^\[\]\\\n])*\]/.exec(value.slice(end));
          if (label) {
            const name = label[0].slice(0, -1);
            const link = destination(value, end + label[0].length);
            if (link) {
              end = link.end;
              const title = link.title ? ' title="' + escapeHtml(decodeEntities(link.title)) + '"' : "";
              if (part === "![") {
                const src = assetUrl(link.raw);
                html = src ? '<img loading="lazy" src="' + escapeHtml(src) + '" alt="' + escapeHtml(name) + '"' + title + ">" : escapeHtml(name);
              } else html = "<a" + hrefAttributes(link.raw) + title + ">" + inline(name, depth + 1) + "</a>";
            } else if (part === "[" && /^\^[^\s\]]+$/.test(name) && definitions.has(name.slice(1))) {
              end += label[0].length;
              const key = name.slice(1);
              if (!footnotes.has(key)) footnotes.set(key, { number: footnotes.size + 1, refs: 0 });
              const note = footnotes.get(key);
              note.refs += 1;
              html = '<sup id="fnref-' + note.number + "-" + note.refs + '"><a href="#fn-' + note.number + '">' + note.number + "</a></sup>";
            }
          }
        } else if (part === "<") {
          const autolink = /^<(https?:\/\/[^<>\s]+|[\w.+-]+@[\w.-]+\.[\w-]+)>/i.exec(value.slice(start));
          if (autolink) {
            const link = autolink[1];
            html = "<a" + hrefAttributes(link.includes("://") ? link : "mailto:" + link) + ">" + escapeHtml(link) + "</a>";
            end = start + autolink[0].length;
          } else {
            const tag = rawTag(value, start);
            if (tag) ({ html, end } = tag);
          }
        } else if (part[0] === "&") html = escapeHtml(decodeEntities(part));
        else if (part === "\n" && /(?: {2,}|\\)$/.test(value.slice(offset, start))) {
          const line = value.slice(offset, start).replace(/(?: {2,}|\\)$/, "");
          text += escapeHtml(line) + protect("<br>\n");
          offset = end;
          continue;
        } else if (/^https?:\/\//i.test(part) && (start === 0 || /[\s(]/.test(value[start - 1]))) {
          let link = part.replace(/[.,!?;:]+$/, "");
          while (link.endsWith(")") && link.split(")").length > link.split("(").length) link = link.slice(0, -1);
          html = "<a" + hrefAttributes(link) + ">" + escapeHtml(link) + "</a>";
          end = start + link.length;
        }
        if (html !== undefined) {
          text += escapeHtml(value.slice(offset, start)) + protect(html);
          offset = end;
        }
        pattern.lastIndex = end;
      }
      text += escapeHtml(value.slice(offset));
      return text
        .replace(/\*\*\*(?=\S)(.+?\S|\S)\*\*\*/g, "<em><strong>$1</strong></em>")
        .replace(/(\*\*|__)(?=\S)(.+?\S|\S)\1/g, "<strong>$2</strong>")
        .replace(/~~(?=\S)(.+?\S|\S)~~/g, "<del>$1</del>")
        .replace(/(?<!\*)\*(?![\s*])([^*\n]*?[^\s*])\*(?!\*)/g, "<em>$1</em>")
        .replace(/(?<![\p{L}\p{N}_])_(?![\s_])([^_\n]*?[^\s_])_(?![\p{L}\p{N}_])/gu, "<em>$1</em>")
        .replace(/\0(\d+)\0/g, (_, index) => tokens[Number(index)]);
    }

    function heading(value, level) {
      const html = inline(value.trim().replace(/\s+#+\s*$/, ""));
      const text = plainText(html);
      let slug = text.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "").trim().replace(/\s+/gu, "-") || "section";
      if (/^(?:fn|fnref)-\d+(?:-\d+)?$/.test(slug)) slug = "heading-" + slug;
      let id = slug;
      for (let duplicate = 1; ids.has(id); duplicate += 1) id = slug + "-" + duplicate;
      ids.add(id);
      toc.push({ level, text, id });
      return "<h" + level + ' id="' + escapeHtml(id) + '">' + html + "</h" + level + ">";
    }

    const fencePattern = /^ {0,3}(`{3,}|~{3,})\s*([^ \t`~]+)?.*$/;
    const hrPattern = /^ {0,3}(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/;
    const listPattern = /^( {0,3})([-+*]|\d{1,9}[.)])([ \t]+)(.*)$/;
    const footerPattern = /^ {0,3}\[\^([^\s\]]+)\]:\s*(.*)$/;
    const atx = /^ {0,3}(#{1,6})(?:[ \t]+(.*)|$)/;
    const blockHtml = /^ {0,3}<(?:\/?(?:details|summary|div|p|table|thead|tbody|tr|td|th|picture|source|hr|script|iframe|object|embed|form|style|template|svg|math)(?=[\s/>])|!--)/i;
    const isBlockStart = (line) => !line.trim() || atx.test(line) || fencePattern.test(line) || hrPattern.test(line) ||
      /^\s{0,3}(?:>|\$\$|\\\[)/.test(line) || listPattern.test(line) || footerPattern.test(line) || blockHtml.test(line);

    function blocks(rows, depth = 0) {
      if (depth > 24) return "<p>" + escapeHtml(rows.join("\n")) + "</p>";
      const out = [];
      for (let index = 0; index < rows.length;) {
        const line = rows[index];
        if (!line.trim()) { index += 1; continue; }
        const fence = fencePattern.exec(line);
        const title = atx.exec(line);
        const quote = /^ {0,3}> ?/.exec(line);
        const item = listPattern.exec(line);
        const blockMath = /^\s{0,3}(\$\$|\\\[)(.*)$/.exec(line);
        const setext = /^ {0,3}(=+|-+)\s*$/.exec(rows[index + 1] || "");
        if (fence) {
          const closing = new RegExp("^ {0,3}" + fence[1][0] + "{" + fence[1].length + ",}[ \\t]*$");
          const code = [];
          index += 1;
          while (index < rows.length && !closing.test(rows[index])) code.push(rows[index++]);
          if (index < rows.length) index += 1;
          const value = escapeHtml(code.join("\n"));
          const lang = /^[\w+-]+$/.test(fence[2] || "") ? fence[2].toLowerCase() : "";
          if (lang === "mermaid") {
            hasMermaid = true;
            out.push('<div class="t3md-mermaid" data-source="' + value + '"><details><summary>Mermaid source</summary><pre>' + value + "</pre></details></div>");
          } else {
            hasCode = true;
            out.push("<pre><code" + (lang ? ' class="language-' + lang + '"' : "") + ">" + value + "</code></pre>");
          }
        } else if (blockMath) {
          const stop = blockMath[1] === "$$" ? "$$" : "\\]";
          const parts = [blockMath[2]];
          let end = index;
          while (end + 1 < rows.length && !parts.at(-1).includes(stop) && (parts.length === 1 || parts.at(-1).trim())) {
            parts.push(rows[++end]);
          }
          const close = parts.at(-1).lastIndexOf(stop);
          if (close >= 0 && !parts.at(-1).slice(close + stop.length).trim()) {
            parts[parts.length - 1] = parts.at(-1).slice(0, close);
            out.push(math(parts.join("\n").trim(), true));
            index = end + 1;
          } else {
            out.push("<p>" + inline(line) + "</p>");
            index += 1;
          }
        } else if (title) {
          out.push(heading(title[2] || "", title[1].length));
          index += 1;
        } else if (hrPattern.test(line)) {
          out.push("<hr>");
          index += 1;
        } else if (setext && !quote && !item && !blockHtml.test(line)) {
          out.push(heading(line, setext[1][0] === "=" ? 1 : 2));
          index += 2;
        } else if (quote) {
          const body = [];
          while (index < rows.length && /^ {0,3}>/.test(rows[index])) body.push(rows[index++].replace(/^ {0,3}> ?/, ""));
          const type = /^\[!([A-Z]+)\]\s*(.*)$/.exec(body[0]);
          if (type && alerts.has(type[1])) {
            body[0] = type[2];
            out.push('<aside class="t3md-alert t3md-alert-' + type[1].toLowerCase() + '"><strong>' +
              type[1][0] + type[1].slice(1).toLowerCase() + "</strong>" + blocks(body, depth + 1) + "</aside>");
          } else out.push("<blockquote>" + blocks(body, depth + 1) + "</blockquote>");
        } else if (item) {
          const ordered = /^\d/.test(item[2]);
          const tag = ordered ? "ol" : "ul";
          const items = [];
          let taskList = false;
          for (let current; index < rows.length && (current = listPattern.exec(rows[index]));) {
            if (current[1] !== item[1] || /^\d/.test(current[2]) !== ordered || hrPattern.test(rows[index])) break;
            const indent = current[1].length + current[2].length + current[3].replace(/\t/g, "    ").length;
            const body = [current[4]];
            index += 1;
            for (let continuation; index < rows.length;) {
              continuation = rows[index].replace(/^\t/, "    ");
              if (!continuation.trim() && /^\s+\S/.test(rows[index + 1] || "")) body.push("");
              else if (continuation.startsWith(" ".repeat(indent))) body.push(continuation.slice(indent));
              else break;
              index += 1;
            }
            const task = /^\[([ xX])\]\s+/.exec(body[0]);
            if (task) {
              taskList = true;
              body[0] = body[0].slice(task[0].length);
              items.push('<li class="t3md-task"><input type="checkbox" aria-label="Task" disabled' +
                (task[1] === " " ? "" : " checked") + ">" + blocks(body, depth + 1) + "</li>");
            } else items.push("<li>" + blocks(body, depth + 1) + "</li>");
            while (index < rows.length && !rows[index].trim()) index += 1;
          }
          out.push("<" + tag + (ordered && Number.parseInt(item[2], 10) !== 1 ? ' start="' + Number.parseInt(item[2], 10) + '"' : "") +
            (taskList ? ' class="t3md-task-list"' : "") + ">" + items.join("") + "</" + tag + ">");
        } else if (blockHtml.test(line)) {
          const firstTag = /^ {0,3}<([a-z]+)/i.exec(line)?.[1].toLowerCase();
          if (firstTag && blockedTags.has(firstTag) && firstTag !== "embed") {
            const closing = new RegExp("</" + firstTag + "\\s*>", "i");
            index += 1;
            if (!closing.test(line)) {
              while (index < rows.length && !closing.test(rows[index])) index += 1;
              if (index < rows.length) index += 1;
            }
          } else {
            const body = [line.trim()];
            if (line.trimStart().startsWith("<!--")) {
              while (index + 1 < rows.length && !body.at(-1).includes("-->")) body.push(rows[++index]);
            }
            out.push(inline(body.join("\n")));
            index += 1;
          }
        } else {
          const head = line.includes("|") ? tableCells(line) : null;
          const specs = head && (tableCells(rows[index + 1] || "") ||
            (/^:?-{3,}:?$/.test(rows[index + 1]?.trim() || "") ? [rows[index + 1].trim()] : null));
          if (specs && specs.length === head.length && specs.every((cell) => /^:?-{3,}:?$/.test(cell))) {
            const align = specs.map((cell) => cell.endsWith(":") ? cell.startsWith(":") ? "center" : "right" : cell.startsWith(":") ? "left" : "");
            const row = (cells, tag) => "<tr>" + align.map((value, col) => "<" + tag +
              (value ? ' class="align-' + value + '" style="text-align:' + value + '"' : "") + ">" +
              inline(cells[col] || "") + "</" + tag + ">").join("") + "</tr>";
            index += 2;
            const body = [];
            for (let cells; index < rows.length && !isBlockStart(rows[index]) && (cells = tableCells(rows[index])); index += 1) {
              body.push(row(cells, "td"));
            }
            out.push('<div class="t3md-table"><table><thead>' + row(head, "th") + "</thead><tbody>" + body.join("") + "</tbody></table></div>");
          } else {
            const paragraph = [line];
            index += 1;
            while (index < rows.length && !isBlockStart(rows[index])) paragraph.push(rows[index++]);
            out.push("<p>" + inline(paragraph.join("\n")) + "</p>");
          }
        }
      }
      return out.join("\n");
    }

    // Definitions outside fenced code are collected before rendering earlier references.
    const body = [];
    let openFence = null;
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      if (openFence) {
        if (openFence.test(line)) openFence = null;
      } else {
        const fence = fencePattern.exec(line);
        if (fence) openFence = new RegExp("^ {0,3}" + fence[1][0] + "{" + fence[1].length + ",}\\s*$");
        else {
          const definition = footerPattern.exec(line);
          if (definition) {
            const text = [definition[2]];
            while (/^(?: {4}|\t)/.test(lines[index + 1] || "")) text.push(lines[++index].replace(/^(?: {4}|\t)/, ""));
            definitions.set(definition[1], text);
            body.push("");
            continue;
          }
        }
      }
      body.push(line);
    }

    let html = blocks(body);
    if (footnotes.size) {
      const notes = [];
      for (const [key, note] of footnotes) {
        const text = blocks(definitions.get(key));
        const links = Array.from({ length: note.refs }, (_, i) =>
          '<a href="#fnref-' + note.number + "-" + (i + 1) + '" aria-label="Back to reference ' + (i + 1) + '">↩</a>').join(" ");
        notes.push('<li id="fn-' + note.number + '">' + text + " " + links + "</li>");
      }
      html += '\n<section class="t3md-footnotes" aria-label="Footnotes"><hr><ol>' + notes.join("") + "</ol></section>";
    }

    const words = raw.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[\p{L}\p{N}]+/gu)?.length ?? 0;
    return {
      html, toc, frontmatter, hasMath, hasMermaid, hasCode,
      stats: { chars: Array.from(raw).length, words, lines: raw ? raw.split("\n").length : 0, readingMinutes: words ? Math.ceil(words / 220) : 0 },
    };
  }

  globalThis.T3MdParser = Object.freeze({ parseMarkdown });
})();
