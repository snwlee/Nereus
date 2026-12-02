import { describe, it, expect } from "vitest";
import { validate, inScope, isForbiddenPurpose, originOf } from "../../plugins/nereus-rea/lib/authz.mjs";
const base = { version: 1, basis: "owned", requester: "me", approver: "me", reference: "self", purpose: "우리 앱 동작 확인",
  mode: "static", targets: [{ path: "/work/app" }], expires: "2027-01-01", recordedAt: "2026-12-02" };
const now = new Date("2026-12-02T10:00:00Z");
describe("authz", () => {
  it("본인 소유 자기 승인", () => expect(validate(base, { now }).ok).toBe(true));
  it("licensed 자기 승인(대소문자만 다름) 거절", () => { const r = validate({ ...base, basis: "licensed", approver: " ME " }, { now }); expect(r.ok).toBe(false); expect(r.reasons.join()).toMatch(/승인자/); });
  it("필수 누락", () => { const { reference, ...rest } = base; expect(validate(rest, { now }).ok).toBe(false); });
  it("만료 당일 유효, 다음 날 무효", () => { expect(validate({ ...base, expires: "2026-12-02" }, { now }).ok).toBe(true);
    expect(validate({ ...base, expires: "2026-12-01" }, { now }).ok).toBe(false); });
  it("없는 날짜", () => expect(validate({ ...base, expires: "2027-02-30" }, { now }).ok).toBe(false));
  it("macOS 는 대소문자를 가리지 않는다", () => expect(inScope("/Work/App/a", { roots: ["/work/app"], cwd: "/", platform: "darwin" })).toBe(true));
  it("366일 상한", () => expect(validate({ ...base, expires: "2028-01-01" }, { now }).ok).toBe(false));
  it("금지 목적", () => { expect(isForbiddenPurpose("라이선스 체크 우회")).toBe(true); expect(isForbiddenPurpose("keygen 만들기")).toBe(true);
    expect(isForbiddenPurpose("DRM bypass")).toBe(true); expect(isForbiddenPurpose("우리 앱 안티치트 점검")).toBe(false);
    expect(isForbiddenPurpose("라이선스 표기 확인")).toBe(false); expect(isForbiddenPurpose("인증 흐름 이해")).toBe(false); });
  it("범위", () => { const o = { roots: ["/work/app"], cwd: "/work", platform: "linux" };
    expect(inScope("/work/app/a.bin", o)).toBe(true); expect(inScope("app/a.bin", o)).toBe(true);
    expect(inScope("/work/app/../../etc/passwd", o)).toBe(false); expect(inScope("/work/app2/x", o)).toBe(false);
    expect(inScope("C:\\Work\\App\\a.exe", { roots: ["c:\\work\\app"], cwd: "c:\\", platform: "win32" })).toBe(true); });
  it("오리진", () => { expect(originOf("https://a.example/x?y")).toBe("https://a.example"); expect(originOf("http://a.example:8080/")).toBe("http://a.example:8080");
    expect(originOf("file:///etc/passwd")).toBe(null); expect(originOf("data:text/html,x")).toBe(null); });
});
