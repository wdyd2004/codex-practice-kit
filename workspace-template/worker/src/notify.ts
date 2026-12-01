// 관리자 알림 (실습용이라 콘솔에만 찍는다. 실제 서비스라면 Slack·문자로 보낸다)
export function notifyAdmin(title: string, lines: string[]) {
  console.log(`[관리자 알림] ${title}`);
  for (const l of lines) console.log(`  - ${l}`);
}
