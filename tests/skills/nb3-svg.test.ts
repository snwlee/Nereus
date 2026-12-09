import { describe, it, expect, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
// @ts-expect-error — .mjs 모듈
import * as nb3 from "../../plugins/nereus/skills/image/scripts/nb3-svg.mjs";

const SECRET = "AIza-TEST-SECRET-VALUE";
const svgB64 = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><g id="logo"><text>Hi</text></g></svg>').toString("base64");
const pngB64 = Buffer.from("PNGDATA").toString("base64");
const okResponse = {
  steps: [{ type: "model_output", content: [
    { type: "image", mime_type: "image/svg+xml", data: svgB64 },
    { type: "image", mime_type: "image/png", data: pngB64 },
  ] }],
};

function run(argv: string[], over: Record<string, unknown> = {}) {
  const logs: string[] = [];
  const errs: string[] = [];
  const fetchImpl = vi.fn(async () => ({ ok: true, status: 200, json: async () => okResponse, text: async () => "" }));
  return {
    logs, errs, fetchImpl,
    done: nb3.main(argv, { env: { GEMINI_API_KEY: SECRET }, fetchImpl, log: (s: string) => logs.push(s), err: (s: string) => errs.push(s), ...over }),
  };
}

describe("nb3-svg 비용 추정", () => {
  it("공식 문서 요율로 상한을 계산한다 (1K·4레이어)", () => {
    const e = nb3.estimateCost({ size: "1K", layers: 4 });
    // (이미지 5장 × 0.0336 + SVG 본문 16k 토큰 × $7.5/1M) × 1.5
    expect(e.usd).toBeCloseTo(0.432, 3); // (0.168 + 0.12) × 1.5 여유
    expect(e.model).toBe("gemini-nano-banana-3");
  });
  it("크기가 커지면 비싸지고 0.5K·잘못된 레이어 수는 거부한다", () => {
    expect(nb3.estimateCost({ size: "8K", layers: 3 }).usd).toBeGreaterThan(nb3.estimateCost({ size: "1K", layers: 3 }).usd);
    expect(() => nb3.estimateCost({ size: "0.5K" })).toThrow(/0\.5K/);
    expect(() => nb3.estimateCost({ layers: 2 })).toThrow(/3~6/);
    expect(() => nb3.estimateCost({ layers: 7 })).toThrow(/3~6/);
  });
});

describe("nb3-svg 승인 게이트 — 유료 호출 전에 막는다", () => {
  it("승인 금액이 없으면 요청을 보내지 않고 예상 비용을 안내한다", async () => {
    const r = run(["generate", "--prompt", "logo"]);
    expect(await r.done).toBe(3);
    expect(r.fetchImpl).not.toHaveBeenCalled();
    expect(r.errs.join("\n")).toMatch(/승인/);
    expect(r.errs.join("\n")).toMatch(/0\.432/);
  });
  it("승인 금액이 예상 비용보다 작아도 보내지 않는다", async () => {
    const r = run(["generate", "--prompt", "logo", "--approve-usd", "0.05"]);
    expect(await r.done).toBe(3);
    expect(r.fetchImpl).not.toHaveBeenCalled();
  });
  it("예상의 2배를 넘는 승인 금액(오입력)은 막는다", async () => {
    const r = run(["generate", "--prompt", "logo", "--approve-usd", "999"]);
    expect(await r.done).toBe(3);
    expect(r.fetchImpl).not.toHaveBeenCalled();
  });
  it("숫자가 아닌 승인 값은 막는다", async () => {
    const r = run(["generate", "--prompt", "logo", "--approve-usd", "yes"]);
    expect(await r.done).toBe(3);
    expect(r.fetchImpl).not.toHaveBeenCalled();
  });
});

describe("nb3-svg 키 처리", () => {
  it("키가 없으면 건너뛰고(4) 호출하지 않으며 안내한다", async () => {
    const r = run(["generate", "--prompt", "logo", "--approve-usd", "0.5"], { env: {} });
    expect(await r.done).toBe(4);
    expect(r.fetchImpl).not.toHaveBeenCalled();
    expect(r.errs.join("\n")).toMatch(/CredStore/);
  });
  it("GEMINI_API_KEY_FILE 에서도 읽는다", () => {
    expect(nb3.resolveKey({ GEMINI_API_KEY_FILE: "/k" }, () => `${SECRET}\n`)).toBe(SECRET);
    expect(nb3.resolveKey({}, () => "x")).toBeNull();
  });
  it("키 값은 출력·로그·에러 어디에도 나오지 않는다", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nb3-"));
    const bad = run(["generate", "--prompt", "logo", "--approve-usd", "0.5", "--out", dir], {
      fetchImpl: async () => ({ ok: false, status: 400, text: async () => `bad key ${SECRET}` }),
    });
    expect(await bad.done).toBe(1);
    const ok = run(["generate", "--prompt", "logo", "--approve-usd", "0.5", "--out", dir]);
    expect(await ok.done).toBe(0);
    for (const s of [...bad.logs, ...bad.errs, ...ok.logs, ...ok.errs]) expect(s).not.toContain(SECRET);
  });
});

describe("nb3-svg 요청·응답 (모킹, 실호출 없음)", () => {
  it("공식 문서의 엔드포인트·헤더·모델·크기로 요청한다", async () => {
    const r = run(["generate", "--prompt", "logo", "--approve-usd", "1", "--size", "2K", "--out", fs.mkdtempSync(path.join(os.tmpdir(), "nb3-"))]);
    expect(await r.done).toBe(0);
    const [url, init] = r.fetchImpl.mock.calls[0] as [string, { headers: Record<string, string>; body: string }];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/interactions");
    expect(init.headers["x-goog-api-key"]).toBe(SECRET);
    expect(init.headers["Api-Revision"]).toBe("2026-05-20");
    const body = JSON.parse(init.body);
    expect(body.model).toBe("gemini-nano-banana-3");
    expect(body.generation_config.image_config.image_size).toBe("2K");
  });
  it("SVG 와 레이어 PNG 를 저장한다", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nb3-"));
    const r = run(["generate", "--prompt", "logo", "--approve-usd", "0.5", "--out", dir, "--name", "mark"]);
    expect(await r.done).toBe(0);
    expect(fs.readFileSync(path.join(dir, "mark.svg"), "utf8")).toContain('<g id="logo">');
    expect(fs.existsSync(path.join(dir, "mark_layer0.png"))).toBe(true);
  });
  it("응답에 SVG·이미지가 없으면 성공으로 보고하지 않는다", async () => {
    const r = run(["generate", "--prompt", "logo", "--approve-usd", "0.5", "--out", fs.mkdtempSync(path.join(os.tmpdir(), "nb3-"))], {
      fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ steps: [] }), text: async () => "" }),
    });
    expect(await r.done).toBe(1);
  });
  it("estimate 는 네트워크·키 없이 동작한다", async () => {
    const r = run(["estimate", "--size", "4K", "--layers", "5"], { env: {} });
    expect(await r.done).toBe(0);
    expect(r.fetchImpl).not.toHaveBeenCalled();
    expect(r.logs.join("")).toMatch(/예상 비용/);
  });
});

describe("nb3-svg 입력 방어·응답 보존", () => {
  it("--name 이 경로를 벗어나면 쓰지 않는다", async () => {
    const r = run(["generate", "--prompt", "x", "--approve-usd", "0.5", "--name", "../evil", "--out", fs.mkdtempSync(path.join(os.tmpdir(), "nb3-"))]);
    expect(await r.done).toBe(1);
    expect(r.fetchImpl).not.toHaveBeenCalled(); // 유료 호출 전에 막는다
  });
  it("값이 빠진 플래그는 모호한 TypeError 대신 사유를 낸다", async () => {
    const r = run(["generate", "--prompt", "x", "--file"]);
    expect(await r.done).toBe(2);
    expect(r.errs.join("")).toMatch(/--file 에 값이 없다/);
  });
  it("파싱 실패 응답은 키를 지운 채 원본을 남긴다", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nb3-"));
    const r = run(["generate", "--prompt", "x", "--approve-usd", "0.5", "--out", dir, "--name", "m"], {
      fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ weird: SECRET }), text: async () => "" }),
    });
    expect(await r.done).toBe(1);
    const raw = fs.readFileSync(path.join(dir, "m_raw-response.json"), "utf8");
    expect(raw).not.toContain(SECRET);
    expect(raw).toContain("weird");
  });
});
