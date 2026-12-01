# Codex 실습 자료

가상의 전기차 충전 서비스 코드로 Codex CLI 사용법을 익히는 실습 자료입니다. 설치 스크립트를 실행하면 홈 폴더에 `ev-workspace` 작업 공간이 만들어집니다.

## 준비물

- Node.js 22.18 이상 (`node -v`로 확인)
- Git
- Codex CLI (ChatGPT 계정으로 로그인해 둡니다)

## 설치

아래 명령으로 저장소를 내려받습니다. ZIP 파일로 받으려면 저장소 페이지에서 Code → Download ZIP을 고른 뒤 압축을 풀고, 그 폴더에서 터미널을 엽니다.

```
git clone https://github.com/wdyd2004/codex-practice-kit.git
cd codex-practice-kit
```

macOS

```
./setup.sh
```

Windows (PowerShell)

```
.\setup.ps1
```

PowerShell 실행 정책 때문에 스크립트가 실행되지 않으면 아래 명령을 씁니다.

```
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

## 실행

터미널 창을 세 개 열고 창마다 아래 명령을 한 줄씩 실행합니다.

```
cd ~/ev-workspace/api && npm start      # API 서버, http://localhost:4000
cd ~/ev-workspace/web && npm start      # 웹 화면, http://localhost:3000
cd ~/ev-workspace && codex -p ev-practice
```

`-p ev-practice`는 설치 스크립트가 추가한 실습용 프로필을 고르는 옵션입니다. 실습용 설정은 이 옵션으로 Codex를 실행할 때만 적용되고 기존 Codex 설정은 그대로입니다.

## 작업 공간

```
~/ev-workspace/
├─ api/         회원 · 충전소 · 예약 · 결제 API
├─ web/         사용자 화면
├─ worker/      오지 않은 예약 자동 취소 · 충전 실패가 난 충전기 집계
├─ cs/          고객 문의
├─ tickets/     개발 티켓
├─ meetings/    회의록
└─ team-wiki/   위키 실습용 폴더
```

실습에서는 코드의 버그를 찾아 고치고 아직 구현되지 않은 기능을 추가합니다. 문서와 데이터는 모두 실습용으로 만든 가상 자료입니다.

## 다시 설치하기

`~/ev-workspace` 폴더를 지우고 설치 스크립트를 다시 실행합니다.
