const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const { readFileSync } = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");
const { runInNewContext } = require("node:vm");
const sandbox = { window: {} };
runInNewContext(readFileSync(path.join(__dirname, "../part1/content.js"), "utf8"), sandbox);
const { grammarExercises, questions, reviewWords } = sandbox.window.HskPartOne;

async function run() {
  const isolated = await fs.mkdtemp(path.join(os.tmpdir(), "hsk-single-file-"));
  const file = path.join(isolated, "Nancy 演示.html");
  await fs.copyFile(process.argv[2] || path.join(__dirname, "../../HSK-Nancy-Demo.html"), file);
  const url = pathToFileURL(file).href;
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (const viewport of [{ width: 390, height: 844 }, { width: 1100, height: 900 }]) {
      const mobile = viewport.width === 390;
      const page = await browser.newPage({ locale: "zh-CN", viewport, isMobile: mobile, hasTouch: mobile, offline: true });
      page.setDefaultTimeout(12000);
      const errors = [];
      const unexpectedRequests = [];
      page.on("pageerror", (error) => errors.push(error.stack));
      page.on("request", (request) => {
        const target = request.url();
        if (!target.startsWith("blob:") && !target.startsWith("data:") && target.split(/[?#]/)[0] !== url) unexpectedRequests.push(target);
      });
      const button = (name) => page.getByRole("button", { name, exact: true });
      const action = (name) => page.locator(`#desk-area [data-action="${name}"]`);
      const screen = (name) => page.locator(`#app[data-screen="${name}"]`).waitFor();
      const topic = (n) => page.locator(`.topic-toggle[data-option="${n}"]`);
      const boardTopics = () => page.locator(".overview-notes strong").allTextContents();
      const skip = page.locator("#skip-line");
      const skipSpeech = async () => {
        while (await skip.isEnabled()) await skip.click();
      };
      const answer = (n) => action("choose").nth(n).click();
      const audioReady = (selector) => page.waitForFunction((selector) => {
        const el = document.querySelector(selector);
        return el?.currentSrc.startsWith("blob:") && el.readyState >= 2 && el.duration > 0 && !el.error;
      }, selector);
      await page.goto(`${url}?demo=1`);
      await page.locator("#preview-language").selectOption("en");
      await page.getByRole("heading", { name: "What brings you here today?" }).waitFor();
      await page.locator("#preview-language").selectOption("id");
      await page.getByRole("heading", { name: "Apa tujuanmu belajar kali ini?" }).waitFor();
      await page.locator("#preview-language").selectOption("zh");
      for (const [choice, next] of [
        ["因为兴趣想学中文", "继续"], ["会一些词和简单句", "继续"],
        ["18 岁及以上", "继续"], ["有人一步步带我学", "查看推荐"],
      ]) {
        await button(choice).click();
        await button(next).click();
      }
      await page.locator(".preview-nancy img").evaluate((el) => el.decode());
      await button("跟 Nancy 开始学习").click();
      await screen("door");
      assert.equal(new URL(page.url()).searchParams.get("view"), "classroom");
      await page.locator(".teacher-idle").evaluate((img) => img.decode());
      await audioReady("#teacher-welcome");
      await audioReady("#teacher-motion");
      await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth);

      await button("选择课程").click();
      await button("HSK 1").click();
      await page.locator(".course-lesson summary").first().click();
      await page.locator('.course-row[data-lesson="1"][data-option="1"]').click();
      await topic(1).click();
      await topic(3).click();
      await button("开始上课").click();
      await screen("overview");
      assert.deepEqual(await boardTopics(), ["语法"]);
      await audioReady("#speech");
      await skipSpeech();
      await button("进入语法").click();
      for (const state of ["grammar-intro", "example", "example", "example", "explain"]) {
        await screen(state);
        await skipSpeech();
        await action("next").click();
      }
      for (const step of grammarExercises) {
        await screen(step.type);
        await skipSpeech();
        if (step.kind === "order") {
          for (const n of step.order) await page.locator(`[data-action="add-tile"][data-option="${n}"]`).click();
          await action("submit-tiles").click();
        } else await answer(step.answer);
        await action("next").click();
      }
      await screen("summary");
      await skipSpeech();
      await screen("review-grammar");
      await skipSpeech();
      await button("会用了").click();
      const backToPreview = async () => {
        await screen("review-end");
        await skipSpeech();
        await button("返回本节预览").click();
        await screen("door");
      };
      await backToPreview();
      assert.equal(await page.getByRole("checkbox", { checked: true }).count(), 1);
      assert.equal(await topic(2).getAttribute("aria-checked"), "true");

      await topic(1).click();
      await topic(3).click();
      await topic(2).click();
      await page.locator("#demo-location").selectOption({ label: "下课总结" });
      await screen("summary");
      assert.deepEqual(await boardTopics(), ["生词", "课文"]);
      await skipSpeech();
      for (const { answer: correct } of reviewWords) {
        await screen("review-word");
        await page.locator(".board-picture").evaluate((img) => img.decode());
        await skipSpeech();
        await answer(correct);
        await action("review-next-word").waitFor();
        await skipSpeech();
        await action("review-next-word").click();
      }
      await screen("review-question");
      await skipSpeech();
      await answer(questions[0].answer);
      await action("next").waitFor();
      await skipSpeech();
      await action("next").click();
      await backToPreview();
      assert.equal(await page.getByRole("checkbox", { checked: true }).count(), 2);

      await button("设置").click();
      await page.getByRole("link", { name: "自己学", exact: true }).click();
      await page.waitForURL(/#study$/);
      await page.getByRole("heading", { name: "Part 1 · 饭店对话", exact: true }).waitFor();
      await page.getByRole("link", { name: "切回 Nancy 课堂", exact: true }).click();
      await screen("door");
      await button("刷新演示").click();
      await page.getByRole("heading", { name: "你这次想做什么？", exact: true }).waitFor();
      assert.ok(await button("继续").isDisabled());
      assert.deepEqual(errors, [], "offline JavaScript errors");
      assert.deepEqual(unexpectedRequests, [], "only the standalone file and embedded assets may be requested");
      console.log(`Offline standalone verified at ${viewport.width} × ${viewport.height}`);
      await page.close();
    }
  } finally {
    await browser.close();
    await fs.unlink(file);
    await fs.rmdir(isolated);
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
