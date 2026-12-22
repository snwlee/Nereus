// PowerShell 명령이 드라이브 루트나 홈을 재귀 삭제하는지 본다. 순수 판정.
// 매개변수 순서·쉼표 목록·-Path:값·백틱 줄바꿈이 섞여 정규식 하나로는 새기 쉬워 토큰으로 나눠 본다.
// 실수를 막는 가드이지 보안 경계가 아니다. 변수에 담은 경로나 조립한 명령은 보지 않는다.

const TOKEN_RE = /#[^\n]*|&&|\|\||[;|&\n{}()]|(?:\$\{[^}]*\}|"[^"]*"|'[^']*'|[^\s;|&{}(),"'])+/g;
const SEPARATORS = new Set(["&&", "||", ";", "&", "\n", "{", "}", "(", ")"]);
const DELETE_NAMES = new Set(["remove-item", "ri", "rm", "rmdir", "rd", "del", "erase"]);
const LIST_NAMES = new Set(["get-childitem", "gci", "ls", "dir", "get-item", "gi"]);
const ROOT_RE = /^(?:(?:[a-z]:|~|\$\{?(?:home|env:(?:userprofile|systemdrive|homedrive|homepath))\}?)[\\/]*|[\\/]+)(?:\*(?:\.\*)?)?$/i;

/** 문장 → 파이프 단계 → 낱말. 따옴표는 벗기고 주석은 버린다. */
function statements(command) {
  const out = [[[]]];
  for (const [tok] of String(command).replace(/`\r?\n/g, " ").matchAll(TOKEN_RE)) {
    if (tok.startsWith("#")) continue;
    if (SEPARATORS.has(tok)) out.push([[]]);
    else if (tok === "|") out.at(-1).push([]);
    else out.at(-1).at(-1).push(tok.replace(/["']/g, ""));
  }
  return out;
}

const commandName = (word) => word.replace(/^.*[\\/]/, "").toLowerCase();
const isRecurse = (word) => /^-r[a-z]*(?::(?!\$?false$).*)?$/i.test(word) || /^\/s$/i.test(word);
const isRoot = (word) => ROOT_RE.test(word.replace(/^-[a-z]+:/i, ""));

function deletesRootIn(stages) {
  return stages.some((words, i) => {
    const at = words.findIndex((w, j) => DELETE_NAMES.has(commandName(w)) && commandName(words[j - 1] ?? "") !== "git");
    if (at === -1) return false;
    const args = words.slice(at + 1);
    if (!args.some(isRecurse)) return false;
    if (args.some(isRoot)) return true;
    const source = stages[i - 1] ?? []; // Get-ChildItem C:\ | Remove-Item -Recurse
    return LIST_NAMES.has(commandName(source[0] ?? "")) && source.slice(1).some(isRoot) && !source.some((w) => /^-(filter|include)/i.test(w));
  });
}

export function deletesRoot(command) {
  return statements(command).some(deletesRootIn);
}
