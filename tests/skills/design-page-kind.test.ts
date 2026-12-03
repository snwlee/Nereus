import { describe, it, expect } from "vitest";
import { pageKind, tasteState, readiness, builderFor, versionNote, SIGNALS, TASTE_INSTALL, TASTE_ENABLE } from "../../plugins/nereus/skills/design/scripts/page-kind.mjs";
const kind = (brief: string, files?: string[]) => pageKind({ brief, files }).kind;
const on = { installed: true, enabled: true, version: "2.5.1" };
const go = { ok: true, notReady: [] };
describe("design-builders.page-kind", () => {
  it("기준 표", () => {
    expect(SIGNALS.landing.brief).toEqual(["랜딩", "마케팅 페이지", "마케팅 사이트", "회사 소개", "홈페이지", "웹사이트", "프로모션 페이지", "제품 소개 페이지", "브랜드 사이트", "포트폴리오 사이트", "landing", "landing page", "marketing page", "marketing site", "homepage", "website", "company site"]);
    expect(SIGNALS.app.brief).toEqual(["대시보드", "관리자", "관리 화면", "관리 페이지", "어드민", "백오피스", "편집기", "앱 화면", "설정 화면", "dashboard", "admin", "back office", "backoffice", "settings page"]);
    expect(SIGNALS.landing.files).toEqual(["landing", "(landing)", "(marketing)"]);
    expect(SIGNALS.app.files).toEqual(["admin", "dashboard", "settings", "(admin)", "(dashboard)", "(app)"]);
  });
  it("파일 없는 신규 랜딩", () => expect(pageKind({ brief: "카페 랜딩페이지 만들어줘" })).toEqual({ kind: "landing", signals: ["랜딩"] }));
  it("회사 웹사이트", () => expect(kind("Build our company website")).toBe("landing"));
  it("복수형", () => expect(kind("three marketing pages for the launch")).toBe("landing"));
  it("폼·회원가입은 신호 아님", () => expect(kind("문의 폼과 회원가입 버튼이 있는 랜딩")).toBe("landing"));
  it("한 대상에 랜딩과 대시보드", () => expect(kind("마케팅 사이트와 관리자 대시보드")).toBe("app"));
  it("관리 화면 반례", () => expect(kind("프로모션 페이지 관리 화면")).toBe("app"));
  it("알려진 오분류 landing→app", () => expect(kind("대시보드 미리보기 섹션이 있는 SaaS 랜딩")).toBe("app"));
  it("단어 경계: administration 은 admin 아님", () => expect(kind("Administration platform landing page")).toBe("landing"));
  it("editor 는 신호 아님", () => expect(kind("photo editor app landing")).toBe("landing"));
  it("대소문자", () => expect(kind("LANDING for our startup")).toBe("landing"));
  it("앱 내부 marketing 폴더", () => expect(kind("", ["src/lib/marketing/sync.ts"])).toBe("unknown"));
  it("확장자를 뗀 파일 이름", () => expect(pageKind({ brief: "", files: ["src/pages/Landing.tsx"] })).toEqual({ kind: "landing", signals: ["file:landing"] }));
  it("브리프 랜딩·파일 앱", () => expect(kind("랜딩", ["src/admin/Users.tsx"])).toBe("app"));
  it("Windows 경로 구분자", () => expect(pageKind({ brief: "", files: ["src\\app\\(marketing)\\page.tsx"] })).toEqual({ kind: "landing", signals: ["file:(marketing)"] }));
  it("signals 순서와 중복 제거", () => expect(pageKind({ brief: "랜딩 랜딩 대시보드", files: ["src/landing/a.tsx"] }).signals).toEqual(["랜딩", "file:landing", "대시보드"]));
  it("신호 없음", () => expect(pageKind({ brief: "버튼 색 바꿔줘" })).toEqual({ kind: "unknown", signals: [] }));
});
describe("design-builders.builder", () => {
  it("실행 가능한 랜딩", () => expect(builderFor("landing", { taste: on, ready: go })).toEqual({ builder: "taste-skill", skill: "taste-skill:design-taste-frontend" }));
  it("앱", () => expect(builderFor("app", { taste: on, ready: go })).toEqual({ builder: "default" }));
  it("unknown", () => expect(builderFor("unknown", { taste: on, ready: go })).toEqual({ builder: "default" }));
  it("미설치이면서 요건 미충족", () => expect(builderFor("landing", { taste: { installed: false, enabled: false, version: null }, ready: { ok: false, notReady: ["node<22"] } })).toEqual({ builder: "default", install: TASTE_INSTALL, notReady: ["node<22"] }));
  it("설치됐지만 비활성", () => expect(builderFor("landing", { taste: { installed: true, enabled: false, version: "2.5.1" }, ready: go })).toEqual({ builder: "default", enable: TASTE_ENABLE }));
  it("요건 미충족", () => expect(builderFor("landing", { taste: on, ready: { ok: false, notReady: ["no-chrome"] } })).toEqual({ builder: "default", notReady: ["no-chrome"] }));
  it("설치·활성 명령", () => {
    expect(TASTE_INSTALL).toEqual(["nereus:skill-audit 로 Leonxlnx/taste-skill 점검", "claude plugin marketplace add Leonxlnx/taste-skill", "claude plugin install taste-skill@taste-skill --scope project"]);
    expect(TASTE_ENABLE).toEqual(["claude plugin enable taste-skill@taste-skill --scope project"]);
  });
  it("tasteState", () => {
    expect(tasteState([], [])).toEqual({ installed: false, enabled: false, version: null });
    expect(tasteState([{ name: "taste-skill@taste-skill", enabled: true, version: "2.5.1" }], [])).toEqual({ installed: true, enabled: true, version: "2.5.1" });
    expect(tasteState([{ name: "taste-skill@taste-skill", enabled: false }], [{}, { "taste-skill@taste-skill": true }])).toEqual({ installed: true, enabled: true, version: null });
    expect(tasteState([{ name: "taste-skill@taste-skill", enabled: true }], [{ "taste-skill@taste-skill": false }])).toEqual({ installed: true, enabled: false, version: null });
    expect(tasteState([{ name: "taste-skill@copycat", enabled: true, version: "9" }], [])).toEqual({ installed: false, enabled: false, version: null });
  });
  it("readiness", () => {
    expect(readiness({ nodeVersion: "v20.20.2", chromePath: "" })).toEqual({ ok: false, notReady: ["node<22", "no-chrome"] });
    expect(readiness({ nodeVersion: "v24.1.0", chromePath: null })).toEqual({ ok: false, notReady: ["no-chrome"] });
    expect(readiness({ nodeVersion: "v22.0.0", chromePath: "/usr/bin/chromium" })).toEqual({ ok: true, notReady: [] });
    expect(readiness({ nodeVersion: "garbage", chromePath: "/x" })).toEqual({ ok: false, notReady: ["node<22"] });
  });
  it("versionNote", () => {
    expect(versionNote(on)).toBeNull();
    expect(versionNote({ installed: false, enabled: false, version: null })).toBeNull();
    expect(versionNote({ installed: true, enabled: true, version: "2.6.0" })).toBe("taste-skill 2.6.0 은 Nereus 가 기준으로 삼은 2.5.1 과 다르다 — skill-audit 로 다시 점검");
    expect(versionNote({ installed: true, enabled: true, version: null })).toBe("taste-skill 버전을 알 수 없다 — skill-audit 로 다시 점검");
  });
});
