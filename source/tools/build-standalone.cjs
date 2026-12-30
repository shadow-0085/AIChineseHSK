const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const output = path.resolve(process.argv[2] || path.join(root, "../HSK-Nancy-Demo.html"));
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");
const mime = { ".webp": "image/webp", ".png": "image/png", ".webm": "video/webm", ".wav": "audio/wav" };
const media = {};
function addMedia(dir) {
  for (const item of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const file = path.posix.join(dir, item.name);
    if (item.isDirectory()) addMedia(file);
    else if (mime[path.extname(file)]) media[file] = [mime[path.extname(file)], fs.readFileSync(path.join(root, file)).toString("base64")];
  }
}
addMedia("assets");
addMedia("part1/assets");

function replace(source, before, after) {
  if (source.split(before).length !== 2) throw new Error(`Expected one occurrence of ${before}`);
  return source.replace(before, () => after);
}
function markMedia(text, dir = "") {
  return text.replace(/(?:\.\/|\.\.\/)(?:part1\/)?assets\/[\w/.-]+\.(?:webp|png|webm|wav)\b/g, (url) => {
    const key = path.posix.normalize(path.posix.join(dir, url));
    if (!Object.hasOwn(media, key)) throw new Error(`Missing bundled media: ${key}`);
    return `hsk-offline-asset:${key}`;
  });
}
function body(name) {
  const match = read(name).match(/<body>([\s\S]*?)<\/body>/i);
  if (!match) throw new Error(`Missing body: ${name}`);
  return match[1];
}

let entry = read("entry.js");
entry = replace(entry, '  const release = new URL(document.currentScript.src).searchParams.get("v");', '  const classroom = (query) => window.hskOffline.page("classroom", query);');
entry = replace(entry, '  const classroom = (query) => `./part1/index.html?${query}${location.protocol !== "file:" && release ? `&v=${encodeURIComponent(release)}` : ""}`;', "");
entry = replace(entry, './part1/assets/${image}.webp', '${window.hskOffline.asset(`part1/assets/${image}.webp`)}');
entry = replace(entry, './part1/assets/${q.image}.webp', '${window.hskOffline.asset(`part1/assets/${q.image}.webp`)}');
entry = replace(entry, '`./part1/assets/voice/${value}.wav`', 'window.hskOffline.asset(`part1/assets/voice/${value}.wav`)');

let classroom = read("part1/classroom.js");
classroom = replace(classroom, './assets/${slug}.webp', '${window.hskOffline.asset(`part1/assets/${slug}.webp`)}');
classroom = replace(classroom, '`./assets/voice/${id}-${lineIndices?.[i] ?? i}.wav`', 'window.hskOffline.asset(`part1/assets/voice/${id}-${lineIndices?.[i] ?? i}.wav`)');

const reset = read("demo-tools.js").replace(/  const script = [^\r\n]+[\s\S]*?  const entry = entryURL\.href;/, '  const entry = window.hskOffline.page("entry", "", "#q/0");');
if (reset.includes("document.currentScript")) throw new Error("Reset route was not adapted");

const views = {
  entry: {
    title: "HSK 中文学习",
    css: markMedia(read("entry.css")),
    body: markMedia(body("index.html").replace(/\s*<noscript>.*?<\/noscript>/s, "")),
    script: markMedia(entry),
  },
  classroom: {
    title: "HSK · Part 1｜Nancy 中文课堂",
    css: markMedia(read("style.css")) + "\n" + markMedia(read("part1/part1.css"), "part1"),
    body: markMedia(replace(body("part1/index.html"), 'href="../index.html?from=nancy&amp;v=8887859#study"', 'data-offline-study'), "part1"),
    script: markMedia(classroom, "part1"),
  },
};

const data = JSON.stringify({ media, views, reset, common: ["icons.js", "part1/content.js", "part1/locale.js"].map(read) }).replace(/</g, "\\u003c");
const license = read("LUCIDE-LICENSE.txt").replace(/-->/g, "-- >");
const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <title>HSK Nancy Offline Demo</title>
  <!-- Bundled Lucide license:
${license}
  -->
</head>
<body>
  <noscript>请开启 JavaScript 以体验离线演示。</noscript>
  <script type="application/json" id="hsk-bundle">${data}</script>
  <script>
    (() => {
      const node = document.getElementById("hsk-bundle");
      const { media, views, common, reset } = JSON.parse(node.textContent);
      node.remove();
      const params = new URLSearchParams(location.search);
      const isClassroom = params.get("view") === "classroom";
      const view = isClassroom ? views.classroom : views.entry;
      const urls = new Map();
      function asset(key) {
        if (!urls.has(key)) {
          if (!Object.hasOwn(media, key)) throw new Error("Missing HSK asset: " + key);
          const [type, base64] = media[key];
          const bytes = Uint8Array.from(atob(base64), (byte) => byte.charCodeAt(0));
          urls.set(key, URL.createObjectURL(new Blob([bytes], { type })));
        }
        return urls.get(key);
      }
      function page(view, query = "", hash = "") {
        const url = new URL(location.href);
        url.search = query;
        url.hash = hash;
        if (view === "classroom") url.searchParams.set("view", "classroom");
        if (params.get("demo") === "1") url.searchParams.set("demo", "1");
        return url.href;
      }
      const embedded = (text) => text.replace(/hsk-offline-asset:([\\w/.-]+)/g, (_, key) => asset(key));
      window.hskOffline = { asset, page };
      document.title = view.title;
      if (isClassroom) {
        const theme = document.createElement("meta");
        theme.name = "theme-color";
        theme.content = "#123e35";
        document.head.append(theme);
      }
      const style = document.createElement("style");
      style.textContent = embedded(view.css);
      document.head.append(style);
      const template = document.createElement("template");
      template.innerHTML = embedded(view.body);
      document.body.prepend(template.content);
      const study = document.querySelector("[data-offline-study]");
      if (study) study.href = page("entry", "from=nancy", "#study");
      for (const source of [...common, view.script, reset]) {
        const script = document.createElement("script");
        script.textContent = embedded(source);
        document.body.append(script);
      }
    })();
  </script>
</body>
</html>
`;
fs.writeFileSync(output, html, { flag: "w" });
console.log(`${output}: ${Buffer.byteLength(html)} bytes, ${Object.keys(media).length} embedded media files`);
