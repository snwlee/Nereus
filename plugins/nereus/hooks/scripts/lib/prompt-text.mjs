// UserPromptSubmit 의 prompt 에는 사용자가 쓴 말 말고도 하네스가 붙인 글이 섞인다
// (Orca 의 "[Orca: …]" 안내와 <<< >>> 데이터 블록, <system-reminder>, <task-notification>).
// 그대로 정규식에 넣으면 안내문 속 "not"·"instead"·"에러" 가 교정이나 요청으로 잡힌다.
// 판정하는 쪽(교정 감지·스킬 라우터)은 먼저 ownerText 로 사용자의 말만 남긴다. 순수 함수.

const TAG_BLOCK = /<(system-reminder|task-notification|local-command-[a-z]+|command-(?:name|message|args))>[\s\S]*?<\/\1>/g;
const DATA_BLOCK = /^<<<[ \t]*\r?\n[\s\S]*?^>>>[ \t]*$/gm;
// 안내는 줄 첫머리에서 열리고 줄 끝에서 닫힌다. 본문에 [Waiting] 같은 대괄호가 들어 있을 수 있다.
const ORCA_NOTE = /^\[Orca(?: rules update)?:[\s\S]*?\][ \t]*$/gm;
// 예약·자동 실행 프롬프트는 "When done, … NO_REPLY …" 줄로 끝난다. 본문에서 언급한 것과 구분하려고 마지막 줄만 본다.
const AUTOMATION = /^When done, [^\n]*\bNO_REPLY\b[^\n]*\s*$(?![\s\S])/m;
// 다른 에이전트가 보낸 메일. 안내를 뗀 뒤 이 머리글로 시작한다.
const AGENT_MAIL = /^─{4,} From: /;

export function ownerText(prompt) {
  const text = String(prompt ?? "")
    .replace(TAG_BLOCK, " ")
    .replace(DATA_BLOCK, " ")
    .replace(ORCA_NOTE, " ")
    .trim();
  return AUTOMATION.test(text) || AGENT_MAIL.test(text) ? "" : text;
}
