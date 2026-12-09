// nereus:research 의 옵트인 마지막 단계 — 조사 출처를 NotebookLM 노트북에 넣고 오디오 개요를 받는다.
// 도구: notebooklm-py (teng-lin, MIT, 비공식 API). 규칙: 어떤 실패도 리서치를 막지 않는다(skipped/ok:false 로 낸다).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { pushToNotebook, planSources, isPrivateHost, inProjectRoot, redact, INSTALL, LOGIN, FREE_LIMITS } from "../../plugins/nereus/skills/research/scripts/notebooklm.mjs";

type Call = { args: string[] };
const mk = (script: (args: string[]) => any, opts: { available?: boolean; exists?: (p: string) => boolean } = {}) => {
  const calls: Call[] = [];
  return {
    calls,
    deps: {
      available: () => opts.available ?? true,
      exists: opts.exists ?? (() => false),
      run: (_bin: string, args: string[]) => { calls.push({ args }); return script(args); },
    },
  };
};
const ok = (stdout = "{}") => ({ ok: true, status: 0, stdout, stderr: "" });
const fail = (stderr: string) => ({ ok: false, status: 1, stdout: "", stderr });

describe("planSources — 넣을 출처를 거른다", () => {
  it("URL 과 실제로 있는 파일만 받고, 오타 경로가 텍스트 소스로 새지 않게 한다", () => {
    const p = planSources(["https://a.com/x", "http://b.com", "./r.pdf", "dekc.pptx", "그냥 문장"], (f) => f === "./r.pdf");
    expect(p.accepted).toEqual(["https://a.com/x", "http://b.com", "./r.pdf"]);
    expect(p.rejected.map((r: any) => r.source)).toEqual(["dekc.pptx", "그냥 문장"]);
  });
  it("중복을 없애고 무료 한도(노트북당 50소스)를 넘지 않는다", () => {
    const urls = Array.from({ length: 60 }, (_, i) => `https://e.com/${i % 55}`);
    const p = planSources(urls, () => false);
    expect(p.accepted.length).toBe(FREE_LIMITS.sourcesPerNotebook);
    expect(new Set(p.accepted).size).toBe(p.accepted.length);
    expect(p.rejected.some((r: any) => /한도/.test(r.reason))).toBe(true);
  });
  it("file:// 와 내부 주소 같은 URL 은 받지 않는다", () => {
    const p = planSources(["file:///etc/passwd", "http://localhost:8080", "http://192.168.0.1/a", "https://ok.com"], () => false);
    expect(p.accepted).toEqual(["https://ok.com"]);
  });
});

describe("planSources — 비밀 경로·옵션 주입", () => {
  it("점파일·키·로그인 저장소와 '-' 로 시작하는 값은 소스로 받지 않는다", () => {
    const all = () => true;
    const p = planSources(["~/.ssh/id_rsa", "/Users/x/.notebooklm/profiles/default/storage_state.json", "./a.pem", "-n", "./ok.pdf"], all);
    expect(p.accepted).toEqual(["./ok.pdf"]);
  });
  it("URL 의 쿼리(서명 토큰)는 결과에 싣지 않고, CLI 인자에는 -- 구분자를 둔다", () => {
    const calls: string[][] = [];
    const deps = { available: () => true, exists: () => false, run: (_b: string, a: string[]) => { calls.push(a); return a[0] === "create" ? { ok: true, status: 0, stdout: '{"notebook":{"id":"n1"}}', stderr: "" } : { ok: true, status: 0, stdout: "{}", stderr: "" }; } };
    const r = pushToNotebook({ title: "-x", sources: ["https://a.com/p?page=SECRETPAGE", "https://a.com/q?sig=SECRETTOKEN"] }, deps);
    expect(JSON.stringify(r)).not.toMatch(/SECRETTOKEN|SECRETPAGE/);
    expect(calls.find((a) => a[0] === "create")).toContain("--");
    expect(calls.find((a) => a[0] === "source")!.at(-2)).toBe("--");
  });
});

describe("isPrivateHost", () => {
  it("사설·CGNAT(Tailscale)·IPv6 ULA·IPv4-mapped·단일 라벨을 막고 공개 호스트는 통과", () => {
    for (const h of ["localhost", "localhost.", "a.localhost", "10.0.0.1", "100.100.1.1", "[fd00::1]", "[fe80::1]", "[::ffff:7f00:1]", "nas", "169.254.169.254", "0.0.0.0", "x.lan"]) expect(isPrivateHost(h), h).toBe(true);
    for (const h of ["example.com", "8.8.8.8", "100.63.0.1", "172.32.0.1"]) expect(isPrivateHost(h), h).toBe(false);
  });
});

describe("파일·URL 제한 2차", () => {
  it("URL 자격증명과 토큰·서명 쿼리는 거부하고 결과에도 싣지 않는다", () => {
    const p = planSources(["https://u:p@a.com/x", "https://a.com/x?X-Amz-Signature=abc", "https://a.com/x?page=2"], () => false);
    expect(p.accepted).toEqual(["https://a.com/x?page=2"]);
    expect(JSON.stringify(p.rejected)).not.toMatch(/u:p|Signature=abc/);
  });
  it("프로젝트 밖·심볼릭 링크로 밖을 가리키는 파일은 거부한다", async () => {
    const fsm = await import("node:fs"); const os = await import("node:os"); const pth = await import("node:path");
    const root = fsm.mkdtempSync(pth.join(os.tmpdir(), "nlm-root-")); const out = fsm.mkdtempSync(pth.join(os.tmpdir(), "nlm-out-"));
    fsm.writeFileSync(pth.join(root, "in.pdf"), "x"); fsm.writeFileSync(pth.join(out, "secret.pdf"), "x");
    fsm.symlinkSync(pth.join(out, "secret.pdf"), pth.join(root, "link.pdf"));
    expect(inProjectRoot(pth.join(root, "in.pdf"), root)).toBe(true);
    expect(inProjectRoot(pth.join(root, "link.pdf"), root)).toBe(false);
    expect(inProjectRoot(pth.join(out, "secret.pdf"), root)).toBe(false);
  });
  it("오디오 저장 경로는 프로젝트 안 상대 경로·오디오 확장자만", () => {
    const happy = (a: string[]) => (a[0] === "create" ? ok('{"notebook":{"id":"n"}}') : ok());
    for (const bad of ["/etc/x.m4a", "../x.m4a", "o.txt", "-x.m4a"]) {
      const { deps } = mk(happy);
      expect(pushToNotebook({ title: "t", sources: ["https://a.com"], audio: { outFile: bad } }, deps).audio, bad).toMatchObject({ ok: false });
    }
  });
});

describe("3라운드 — 프래그먼트·접두 파라미터·체크포인트", () => {
  it("프래그먼트의 access_token 과 client_secret 같은 접두 파라미터를 거부한다", () => {
    const p = planSources(["https://a.com/cb#access_token=zzz", "https://a.com/x?client_secret=1", "https://a.com/x?%74oken=1", "https://a.com/x?q=ok"], () => false);
    expect(p.accepted).toEqual(["https://a.com/x?q=ok"]);
  });
  it("camelCase 토큰 파라미터와 IPv4-embedded IPv6 도 막는다", () => {
    const p = planSources(["https://a.com/x?accessToken=1", "https://a.com/x?idToken=1", "http://[2002:c0a8:101::]/a", "https://ok.com/x?page=1"], () => false);
    expect(p.accepted).toEqual(["https://ok.com/x?page=1"]);
  });
  it("거부된 URL 도 결과에는 쿼리 없이 싣는다", () => {
    const p = planSources(["http://10.0.0.1/a?x=SECRETQ"], () => false);
    expect(JSON.stringify(p.rejected)).not.toContain("SECRETQ");
  });
  it("노트북을 만든 직후 체크포인트로 id 를 남긴다(중간에 끊겨도 id 를 알 수 있다)", () => {
    const seen: any[] = [];
    const { deps } = mk((a) => (a[0] === "create" ? ok('{"notebook":{"id":"n9"}}') : ok()));
    pushToNotebook({ title: "t", sources: ["https://a.com"] }, { ...deps, checkpoint: (r: any) => seen.push(r) });
    expect(seen[0]).toMatchObject({ notebookId: "n9" });
  });
});

describe("pushToNotebook — 시간 예산·파일 제한", () => {
  it("전체 예산을 넘으면 남은 출처를 failed 로 보고하고 멈춘다", () => {
    const { deps, calls } = mk((a) => (a[0] === "create" ? ok('{"notebook":{"id":"n"}}') : ok()));
    const r = pushToNotebook({ title: "t", sources: ["https://a.com", "https://b.com"] }, { ...deps, budgetMs: -1 });
    expect(calls.filter((c) => c.args[0] === "source")).toHaveLength(0);
    expect(r.failed).toHaveLength(2);
  });
  it("문서 확장자가 아닌 파일은 받지 않는다", () => {
    expect(planSources(["./secrets.env", "./a.pdf"], () => true).accepted).toEqual(["./a.pdf"]);
  });
  it("이미 있는 오디오 파일은 덮어쓰지 않는다", () => {
    const { deps } = mk((a) => (a[0] === "create" ? ok('{"notebook":{"id":"n"}}') : ok()), { exists: (p) => p === "o.m4a" });
    const r = pushToNotebook({ title: "t", sources: ["https://a.com"], audio: { outFile: "o.m4a" } }, deps);
    expect(r.audio).toMatchObject({ ok: false });
  });
});

describe("pushToNotebook — 건너뛰기와 실패는 리서치를 막지 않는다", () => {
  it("CLI 가 없으면 건너뛰고 설치 안내를 준다(아무것도 실행하지 않는다)", () => {
    const { deps, calls } = mk(() => ok(), { available: false });
    const r = pushToNotebook({ title: "t", sources: ["https://a.com"] }, deps);
    expect(r).toMatchObject({ ok: false, skipped: true });
    expect(r.fix).toBe(INSTALL);
    expect(calls).toEqual([]);
  });
  it("로그인이 없으면 건너뛰고 로그인 안내를 준다(노트북을 만들지 않는다)", () => {
    const { deps, calls } = mk((a) => (a[0] === "auth" ? fail("AUTH_ERROR: no session") : ok()));
    const r = pushToNotebook({ title: "t", sources: ["https://a.com"] }, deps);
    expect(r).toMatchObject({ ok: false, skipped: true });
    expect(r.fix).toBe(LOGIN);
    expect(calls.some((c) => c.args[0] === "create")).toBe(false);
  });
  it("로그인 없음 사유는 JSON 오류의 message 로 읽는다(마지막 줄 '}' 가 아니라)", () => {
    const { deps } = mk((a) => (a[0] === "auth" ? { ok: false, status: 1, stdout: '{\n "status":"error",\n "details":{"error":"Storage file not found"}\n}', stderr: "" } : ok()));
    const r = pushToNotebook({ title: "t", sources: ["https://a.com"] }, deps);
    expect(r.reason).toContain("Storage file not found");
  });
  it("노트북 생성이 깨지면(비공식 API 변경 등) 예외 없이 ok:false", () => {
    const { deps } = mk((a) => (a[0] === "create" ? fail("boom") : ok()));
    const r = pushToNotebook({ title: "t", sources: ["https://a.com"] }, deps);
    expect(r).toMatchObject({ ok: false, skipped: false });
    expect(r.reason).toMatch(/비공식/);
  });
  it("create 응답이 JSON 이 아니어도 죽지 않는다", () => {
    const { deps } = mk((a) => (a[0] === "create" ? ok("not json") : ok()));
    expect(() => pushToNotebook({ title: "t", sources: ["https://a.com"] }, deps)).not.toThrow();
  });
  it("출처가 하나도 못 쓰이면 노트북을 만들지 않는다", () => {
    const { deps, calls } = mk(() => ok());
    const r = pushToNotebook({ title: "t", sources: ["오타.pptx"] }, deps);
    expect(r.ok).toBe(false);
    expect(calls.some((c) => c.args[0] === "create")).toBe(false);
  });
});

describe("pushToNotebook — 정상 흐름", () => {
  const happy = (a: string[]) => {
    if (a[0] === "auth") return ok('{"status":"ok"}');
    if (a[0] === "create") return ok('{"notebook":{"id":"nb123","title":"t"}}');
    return ok("{}");
  };
  it("노트북 생성 → 소스 추가를 -n 으로 노트북을 못 박아 실행한다(활성 노트북 상태에 기대지 않는다)", () => {
    const { deps, calls } = mk(happy);
    const r = pushToNotebook({ title: "t", sources: ["https://a.com", "https://b.com"] }, deps);
    expect(r).toMatchObject({ ok: true, notebookId: "nb123" });
    expect(r.added).toEqual(["https://a.com", "https://b.com"]);
    const adds = calls.filter((c) => c.args[0] === "source");
    expect(adds).toHaveLength(2);
    for (const c of adds) expect(c.args).toEqual(expect.arrayContaining(["-n", "nb123", "--json"]));
    expect(calls.some((c) => c.args[0] === "generate")).toBe(false); // 오디오는 옵트인
  });
  it("소스 하나가 실패해도 나머지를 계속 넣고 실패를 보고한다", () => {
    const { deps } = mk((a) => (a[0] === "source" && a.includes("https://a.com") ? fail("timeout") : happy(a)));
    const r = pushToNotebook({ title: "t", sources: ["https://a.com", "https://b.com"] }, deps);
    expect(r.ok).toBe(true);
    expect(r.added).toEqual(["https://b.com"]);
    expect(r.failed[0]).toMatchObject({ source: "https://a.com" });
  });
  it("audio 옵션이면 생성 후 내려받고, 한도·실패는 이유와 함께 알리되 ok 는 유지한다", () => {
    const { deps, calls } = mk(happy);
    const r = pushToNotebook({ title: "t", sources: ["https://a.com"], audio: { outFile: "o/p.m4a" } }, deps);
    expect(r.audio).toMatchObject({ ok: true, file: "o/p.m4a" });
    expect(calls.some((c) => c.args[0] === "generate" && c.args[1] === "audio")).toBe(true);
    expect(calls.some((c) => c.args[0] === "download" && c.args[1] === "audio" && c.args.includes("o/p.m4a"))).toBe(true);

    const f = mk((a) => (a[0] === "generate" ? fail("RATE_LIMITED") : happy(a)));
    const r2 = pushToNotebook({ title: "t", sources: ["https://a.com"], audio: { outFile: "o/p.m4a" } }, f.deps);
    expect(r2.ok).toBe(true);
    expect(r2.audio).toMatchObject({ ok: false });
    expect(r2.audio.reason).toMatch(/RATE_LIMITED/);
  });
});

describe("redact — 쿠키·토큰 값은 어떤 출력에도 남기지 않는다", () => {
  it("SID=… 류와 긴 토큰을 가린다", () => {
    const s = redact("cookie SID=g.a000abcdef1234567890 and token ya29.A0ARrdaMabcdefghijklmnop1234567890 end");
    expect(s).not.toMatch(/g\.a000abc|ya29\.A0ARrda/);
    expect(s).toContain("end");
  });
  it("실패 사유에 실린 쿠키가 결과 JSON 에 새지 않는다", () => {
    const { deps } = mk((a) => (a[0] === "create" ? fail("bad SID=g.a000SECRETSECRETSECRET1234") : ok()));
    const r = pushToNotebook({ title: "t", sources: ["https://a.com"] }, deps);
    expect(JSON.stringify(r)).not.toMatch(/SECRETSECRET/);
  });
});

describe("문서와 도구 목록", () => {
  const P = "plugins/nereus";
  it("research 가 옵트인 단계와 무료 한도·비공식 경고·건너뛰기 규칙을 적는다", () => {
    const t = fs.readFileSync(`${P}/skills/research/SKILL.md`, "utf8");
    expect(t).toMatch(/notebook\.mjs|notebooklm\.mjs/);
    expect(t).toMatch(/옵트인/);
    expect(t).toMatch(/비공식/);
    expect(t).toMatch(/50/); // 노트북당 소스 / 하루 질의 한도
    expect(t).toMatch(/건너뛰/);
  });
  it("setup 도구 표에 notebooklm 이 선택으로 있다", async () => {
    const { TOOLS } = await import("../../plugins/nereus/skills/setup/scripts/detect.mjs");
    const t = (TOOLS as any[]).find((x) => x.bin === "notebooklm");
    expect(t).toBeTruthy();
    expect(t.required).toBe(false);
    expect(t.install.darwin).toContain("notebooklm-py");
    expect(t.install.win32).toContain("notebooklm-py");
  });
});
