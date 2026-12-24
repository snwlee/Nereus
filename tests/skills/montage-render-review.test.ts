import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(`plugins/nereus/${p}`, "utf8");
const section = () => read("skills/montage/SKILL.md").split("### 렌더 후 자기검토")[1]?.split("\n### ")[0] ?? "";

describe("nereus:montage 렌더 후 자기검토", () => {
  it("무음·휴대폰 폭에서 처음·중간·끝을 본다", () => {
    for (const t of ["소리 없이", "scale=390", "처음 약속", "중간 근거", "끝에 남는 것"]) expect(section()).toContain(t);
  });
  it("늘어지는 구간을 찾아 의도한 쉼인지 판단한다", () => {
    for (const t of ["freezedetect", "tile=", "의도한 쉼"]) expect(section()).toContain(t);
  });
  it("내보낸 파일의 길이·프레임·크기·색·오디오·탐색을 직접 검사한다", () => {
    for (const t of ["-count_frames", "nb_read_frames", "stream=duration", "width,height", "color_primaries", "-select_streams a", "silencedetect", "seek$p"]) expect(section()).toContain(t);
  });
  it("변수가 끊기지 않게 명령이 한 블록이다", () => {
    expect(section().match(/```bash/g)).toHaveLength(1);
  });
  it("cinetic 출처와 MIT 라이선스를 밝힌다", () => {
    expect(section()).toContain("Leonxlnx/cinetic");
    expect(read("NOTICE")).toContain("github.com/Leonxlnx/cinetic");
    expect(read("LICENSES/MIT-cinetic.txt")).toContain("MIT License");
  });
});
