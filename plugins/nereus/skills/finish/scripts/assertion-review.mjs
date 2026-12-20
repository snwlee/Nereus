// 기존 gate.exclude는 테스트 fixture의 미완료 마커 등을 제외한다.
// 단언 비교는 별도 검토 자료로만 제공하므로 해당 경로도 비교한다.
const TEST = /(^|\/)(tests?|__tests__|spec|test_[^/]+\.py)(\/|$)|(_test|_spec|Tests?|\.test|\.spec)\.[a-z]+$/;
const QUOTED_OR_SPACE = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\/\/.*|#.*|\s+/g;

function assertion(line) {
  const code = line.replace(QUOTED_OR_SPACE, s => /^["'`]/.test(s) ? s : "").replace(/;$/, "");
  const chain = code.match(/^(?:await)?expect\((.+)\)\.(.+?)\((.*)\)$/);
  if (chain) return { line, code, subject: chain[1], matcher: chain[2], expected: chain[3] };
  const call = code.match(/^(?:await)?((?:self\.)?(?:assert|expect|XCTAssert)[\w.]*)\((.*)\)$/);
  if (call) return { line, code, matcher: call[1], expected: call[2] };
  if (/^\s*assert\s+/.test(line)) {
    const comparison = code.match(/^assert(.+?)(==|!=|>=|<=|>|<)(.+)$/);
    if (comparison) return { line, code, subject: comparison[1], matcher: comparison[2], expected: comparison[3] };
    return { line, code, matcher: "assert", expected: code.slice(6) };
  }
  return null;
}

function classify(before, after) {
  if (!after) return "단언 삭제";
  if (before.subject !== after.subject && before.matcher === after.matcher && before.expected === after.expected)
    return "검증 완화 의심 (검증 대상 변경)";
  if (before.matcher !== after.matcher || /\b(?:any|anything|objectContaining|arrayContaining)\(/.test(after.expected))
    return "검증 완화 의심 (조건 변경)";
  return "기대값 변경 의심";
}

// 같은 파일 안에서 동일 단언을 먼저 1:1로 소거한 뒤 남은 변경을 짝짓는다.
function compare({ file, removed, added }) {
  const remaining = added.map(assertion).filter(Boolean);
  function take(predicate) {
    const i = remaining.findIndex(predicate);
    return i < 0 ? null : remaining.splice(i, 1)[0];
  }
  const changed = removed.map(assertion).filter(Boolean).filter(a => !take(b => b.code === a.code));
  return changed.flatMap(a => {
    const b = (a.subject && take(b => a.subject === b.subject)) ||
      take(b => a.matcher === b.matcher) || remaining.shift();
    if (b && a.subject === b.subject && a.matcher === "toEqual" && b.matcher === "toStrictEqual" && a.expected === b.expected) return [];
    if (b && !/^(true|false|null|undefined|True|False|None)$/.test(b.subject) && a.matcher === b.matcher && a.expected === b.expected &&
        /^[\w$]+$/.test(a.subject ?? "") && /^[\w$]+$/.test(b.subject ?? "")) return [];
    return [{ file, reason: classify(a, b), before: a.line.trim(), after: b?.line.trim() }];
  });
}

// 문맥 줄도 포함해 여러 줄 단언을 복원한다. 서로 다른 hunk를 이어 붙이지 않는다.
function statements(lines) {
  const result = [];
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trim();
    if (!/^(?:await\s+)?(?:expect|assert|self\.assert|XCTAssert)/.test(line)) continue;
    const multiline = /[,(\[{]$/.test(line);
    while (i + 1 < lines.length && line.length < 4096 &&
        (/[,(\[{]$/.test(line) || /^\s*\./.test(lines[i + 1]) || (multiline && !/\);?$/.test(line) && /^\s*[)\]}]/.test(lines[i + 1])))) {
      line += " " + lines[++i].trim();
    }
    result.push(line);
  }
  return result;
}

export function assertionReviews(diff) {
  const reviews = [];
  const seen = new Set();
  for (const patch of diff.split(/^diff --git a\//m).slice(1)) {
    const file = patch.match(/^.+? b\/(.+)$/m)?.[1];
    if (!file || !TEST.test(file) || /\.(mdx?|txt|rst|adoc)$/i.test(file) || seen.has(patch.trimEnd())) continue;
    seen.add(patch.trimEnd());
    const removed = [], added = [];
    const hunks = patch.split(/^@@ .*@@.*$/m);
    for (const hunk of hunks.length > 1 ? hunks.slice(1) : hunks) {
      const lines = hunk.split("\n");
      const side = re => statements(lines.filter(l => re.test(l)).map(l => l.slice(1)));
      removed.push(...side(/^[- ]/));
      added.push(...side(/^[+ ]/));
    }
    reviews.push(...compare({ file, removed, added }));
  }
  return reviews;
}
