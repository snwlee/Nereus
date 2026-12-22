// 모든 테스트와 그 자식 프로세스에서 ssh 를 막는다. 테스트별 가짜 ssh 는 이 앞에 끼우며,
// 가짜가 지워진 뒤 남은 프로세스도 진짜 ssh 가 아니라 여기로 떨어진다.
import path from "node:path";
import { fileURLToPath } from "node:url";

const guard = path.dirname(fileURLToPath(import.meta.url));
process.env.PATH = `${guard}${path.delimiter}${process.env.PATH}`;
process.env.DESKTOP_BLENDER_HOST = "bmcp-test.invalid";
